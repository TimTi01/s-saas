import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Injectable, Logger } from '@nestjs/common'
import type { Id, MediaKind, MediaRef } from '../common/types.js'
import { env } from '../config/env.js'

export const MAX_MEDIA_BYTES = 16 * 1024 * 1024

/** Types the browser may show inline. Everything else is offered as a download. */
const INLINE: Record<string, MediaKind> = {
  'image/jpeg': 'image',
  'image/png': 'image',
  'image/webp': 'image',
  'image/gif': 'image',
  'audio/ogg': 'audio',
  'audio/mpeg': 'audio',
  'audio/mp4': 'audio',
  'audio/aac': 'audio',
  'audio/wav': 'audio',
  'audio/webm': 'audio',
  'video/mp4': 'video',
  'video/webm': 'video',
  'video/3gpp': 'video',
}

export const MEDIA_LABEL: Record<MediaKind, string> = {
  image: '[Photo]',
  audio: '[Voice message]',
  video: '[Video]',
  file: '[File]',
}

export function mediaKindOf(mimetype: string): MediaKind {
  return INLINE[mimetype] ?? 'file'
}

@Injectable()
export class MediaService {
  private readonly log = new Logger('MediaService')

  /** Absolute path of the stored file of a message. */
  pathFor(companyId: Id, messageId: Id): string {
    return path.resolve(env.DATA_DIR, 'media', companyId, messageId)
  }

  async save(companyId: Id, messageId: Id, data: Buffer): Promise<void> {
    const file = this.pathFor(companyId, messageId)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, data)
  }

  /**
   * Downloads a file that WAHA has saved and keeps a copy next to the database.
   * WAHA announces its own address (localhost), so the host is replaced by WAHA_URL.
   */
  async fetchFromWaha(
    url: string,
    companyId: Id,
    messageId: Id,
    mimetypeHint: string,
    filename: string | null,
  ): Promise<MediaRef | null> {
    try {
      const src = new URL(url)
      const base = new URL(env.WAHA_URL)
      if (!src.pathname.startsWith('/api/files/')) {
        this.log.warn(`Unexpected media path: ${src.pathname}`)
        return null
      }
      src.protocol = base.protocol
      src.host = base.host

      const res = await fetch(src, {
        headers: env.WAHA_API_KEY ? { 'X-Api-Key': env.WAHA_API_KEY } : {},
        signal: AbortSignal.timeout(60_000),
      })
      if (!res.ok) {
        this.log.warn(`WAHA answered ${res.status} for the media file`)
        return null
      }
      const declared = Number(res.headers.get('content-length') ?? 0)
      if (declared > MAX_MEDIA_BYTES) return null
      const data = Buffer.from(await res.arrayBuffer())
      if (data.length > MAX_MEDIA_BYTES) return null

      const mimetype = (res.headers.get('content-type') ?? mimetypeHint).split(';')[0].trim().toLowerCase()
      const type = mimetypeHint.split(';')[0].trim().toLowerCase() || mimetype
      const file = this.pathFor(companyId, messageId)
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, data)
      return { kind: mediaKindOf(type), mimetype: type, filename, size: data.length }
    } catch (err) {
      this.log.warn(`Could not download media: ${(err as Error).message}`)
      return null
    }
  }
}
