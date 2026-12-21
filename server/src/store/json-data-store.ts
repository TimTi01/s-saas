import { copyFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Logger } from '@nestjs/common'
import { DataStore, type Table, type TableName, type Tables } from './data-store.js'

type Db = { revision: number; tables: { [K in TableName]: Tables[K][] } }

const TABLES: TableName[] = [
  'companies',
  'users',
  'customers',
  'conversations',
  'messages',
  'leads',
  'leadEvents',
  'settings',
  'usage',
  'notifications',
  'config',
  'invites',
  'audit',
]

function emptyDb(): Db {
  return {
    revision: 0,
    tables: Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Db['tables'],
  }
}

/**
 * Keeps all data in one JSON file (data/db.json). Reads are served from memory;
 * every write is saved atomically (temp file + rename), so a crash can never
 * leave a half-written file. Suitable for tests and a handful of users, run as
 * a single process only.
 */
export class JsonDataStore extends DataStore {
  private readonly log = new Logger('JsonDataStore')
  private readonly file: string
  private db: Db = emptyDb()
  private saving: Promise<void> = Promise.resolve()
  private dirty = false
  private lastBackup = 0
  /** Modification time of db.json after our last read or write. */
  private knownMtime: number | null = null

  private constructor(dir: string) {
    super()
    this.file = path.join(dir, 'db.json')
  }

  static async open(dir: string): Promise<JsonDataStore> {
    const store = new JsonDataStore(path.resolve(dir))
    await mkdir(path.dirname(store.file), { recursive: true })
    try {
      const raw = JSON.parse(await readFile(store.file, 'utf8')) as Partial<Db>
      const base = emptyDb()
      store.db = {
        revision: raw.revision ?? 0,
        tables: { ...base.tables, ...(raw.tables ?? {}) },
      }
      store.knownMtime = (await stat(store.file)).mtimeMs
      store.log.log(`Loaded ${store.file}`)
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
      store.log.log(`No data file yet, starting empty: ${store.file}`)
    }
    return store
  }

  get revision(): number {
    return this.db.revision
  }

  /** Waits for pending writes. Called on shutdown. */
  async flush(): Promise<void> {
    await this.saving
  }

  table<K extends TableName>(name: K): Table<Tables[K]> {
    type Row = Tables[K]
    const rows = (): Row[] => this.db.tables[name] as Row[]
    const matches = (row: Row, where?: Partial<Row>) =>
      !where || (Object.entries(where) as [keyof Row, unknown][]).every(([k, v]) => row[k] === v)

    return {
      list: async (where) => rows().filter((r) => matches(r, where)).map((r) => ({ ...r })),
      get: async (id) => {
        const r = rows().find((x) => x.id === id)
        return r ? { ...r } : undefined
      },
      findOne: async (where) => {
        const r = rows().find((x) => matches(x, where))
        return r ? { ...r } : undefined
      },
      insert: async (row) => {
        if (rows().some((x) => x.id === row.id)) throw new Error(`Duplicate id ${row.id} in ${name}`)
        rows().push({ ...row })
        this.touch()
        return { ...row }
      },
      update: async (id, patch) => {
        const list = rows()
        const i = list.findIndex((x) => x.id === id)
        if (i < 0) throw new Error(`Row ${id} not found in ${name}`)
        list[i] = { ...list[i], ...patch, id } as Row
        this.touch()
        return { ...list[i] }
      },
      delete: async (id) => {
        const list = rows()
        const i = list.findIndex((x) => x.id === id)
        if (i < 0) return false
        list.splice(i, 1)
        this.touch()
        return true
      },
    }
  }

  private touch() {
    this.db.revision += 1
    this.dirty = true
    this.saving = this.saving.then(() => this.write()).catch((err) => {
      this.log.error(`Saving failed: ${(err as Error).message}`)
    })
  }

  private async write() {
    if (!this.dirty) return
    this.dirty = false
    // Another process (for example the add-user script) changed the file while the
    // server was running. Saving now would silently erase that change, so refuse loudly.
    const current = await stat(this.file).then(
      (s) => s.mtimeMs,
      () => null,
    )
    if (current !== this.knownMtime) {
      this.dirty = true
      throw new Error(
        'db.json was changed by another process. Stop the server before running scripts that edit data, then restart it.',
      )
    }
    const tmp = `${this.file}.tmp`
    await writeFile(tmp, JSON.stringify(this.db))
    if (Date.now() - this.lastBackup > 60_000) {
      await copyFile(this.file, `${this.file}.bak`).catch(() => undefined)
      this.lastBackup = Date.now()
    }
    await rename(tmp, this.file)
    this.knownMtime = (await stat(this.file)).mtimeMs
  }
}
