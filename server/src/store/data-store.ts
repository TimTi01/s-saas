import type {
  AuditRow,
  Company,
  ConfigRow,
  ConversationRow,
  CustomerRow,
  InviteRow,
  LeadEventRow,
  LeadRow,
  MessageRow,
  NotificationRow,
  SettingsRow,
  UsageRow,
  UserRow,
} from '../common/types.js'

export interface Tables {
  companies: Company
  users: UserRow
  customers: CustomerRow
  conversations: ConversationRow
  messages: MessageRow
  leads: LeadRow
  leadEvents: LeadEventRow
  settings: SettingsRow
  usage: UsageRow
  notifications: NotificationRow
  config: ConfigRow
  invites: InviteRow
  audit: AuditRow
}

export type TableName = keyof Tables

/**
 * The only thing the rest of the app knows about storage. The JSON file store
 * implements it now; a PostgreSQL store can implement the same interface later
 * without touching any service.
 */
export interface Table<T extends { id: string }> {
  list(where?: Partial<T>): Promise<T[]>
  get(id: string): Promise<T | undefined>
  findOne(where: Partial<T>): Promise<T | undefined>
  insert(row: T): Promise<T>
  update(id: string, patch: Partial<Omit<T, 'id'>>): Promise<T>
  /** Removes the row. Returns false if there was none. */
  delete(id: string): Promise<boolean>
}

export abstract class DataStore {
  abstract table<K extends TableName>(name: K): Table<Tables[K]>
  /** Increases on every write. The UI uses it to know when to refresh. */
  abstract get revision(): number
}
