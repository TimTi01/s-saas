import { Injectable, Logger } from '@nestjs/common'
import { env } from '../config/env.js'
import { WhatsappError, WhatsappGateway, type WhatsappSessionInfo } from './whatsapp.gateway.js'

function messageId(id: unknown): string | null {
  if (typeof id === 'string') return id
  const serialized = (id as { _serialized?: unknown } | undefined)?._serialized
  return typeof serialized === 'string' ? serialized : null
}

interface WahaSession {
  status?: string
  me?: { id?: string; pushName?: string } | null
}

function toInfo(s: WahaSession): WhatsappSessionInfo {
  const id = s.me?.id
  return {
    status: s.status ?? 'UNKNOWN',
    phone: id ? id.replace(/@.*$/, '').replace(/\D/g, '') || null : null,
    pushName: s.me?.pushName ?? null,
  }
}

const enc = encodeURIComponent

@Injectable()
export class WahaGateway extends WhatsappGateway {
  private readonly log = new Logger('WahaGateway')

  private headers(json: boolean, accept?: string): Record<string, string> {
    return {
      ...(json ? { 'Content-Type': 'application/json' } : {}),
      ...(accept ? { Accept: accept } : {}),
      ...(env.WAHA_API_KEY ? { 'X-Api-Key': env.WAHA_API_KEY } : {}),
    }
  }

  private async fetchWaha(method: 'GET' | 'POST', path: string, body?: unknown, accept?: string): Promise<Response> {
    try {
      return await fetch(`${env.WAHA_URL}${path}`, {
        method,
        headers: this.headers(body !== undefined, accept),
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      })
    } catch (err) {
      throw new WhatsappError(`WAHA is not reachable at ${env.WAHA_URL}: ${(err as Error).message}`)
    }
  }

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const res = await this.fetchWaha(method, path, body)
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 300)
      throw new WhatsappError(`WAHA answered ${res.status} for ${method} ${path}: ${text}`, res.status)
    }
    const text = await res.text()
    return (text ? JSON.parse(text) : {}) as T
  }

  async sendText(session: string, chatId: string, text: string): Promise<{ id: string | null }> {
    const data = await this.call<{ id?: unknown }>('POST', '/api/sendText', { session, chatId, text })
    return { id: messageId(data.id) }
  }

  async sendMedia(
    session: string,
    chatId: string,
    media: { kind: 'image' | 'audio' | 'video' | 'file'; mimetype: string; filename: string; data: Buffer },
    caption: string,
  ): Promise<{ id: string | null }> {
    const endpoint =
      media.kind === 'image' ? '/api/sendImage' : media.kind === 'video' ? '/api/sendVideo' : '/api/sendFile'
    const data = await this.call<{ id?: unknown }>('POST', endpoint, {
      session,
      chatId,
      file: { mimetype: media.mimetype, filename: media.filename, data: media.data.toString('base64') },
      ...(caption ? { caption } : {}),
    })
    return { id: messageId(data.id) }
  }

  async sendSeen(session: string, chatId: string): Promise<void> {
    await this.call('POST', '/api/sendSeen', { session, chatId }).catch((err) =>
      this.log.debug(`sendSeen failed: ${(err as Error).message}`),
    )
  }

  async startTyping(session: string, chatId: string): Promise<void> {
    await this.call('POST', '/api/startTyping', { session, chatId }).catch((err) =>
      this.log.debug(`startTyping failed: ${(err as Error).message}`),
    )
  }

  async stopTyping(session: string, chatId: string): Promise<void> {
    await this.call('POST', '/api/stopTyping', { session, chatId }).catch((err) =>
      this.log.debug(`stopTyping failed: ${(err as Error).message}`),
    )
  }

  async resolveChatId(session: string, phone: string): Promise<string | null> {
    const digits = phone.replace(/\D/g, '')
    const data = await this.call<{ numberExists?: boolean; chatId?: string | null }>(
      'GET',
      `/api/contacts/check-exists?phone=${digits}&session=${enc(session)}`,
    )
    return data.numberExists && data.chatId ? data.chatId : null
  }

  async lidToPhone(session: string, lid: string): Promise<string | null> {
    try {
      const data = await this.call<{ pn?: string | null }>('GET', `/api/${enc(session)}/lids/${enc(lid)}`)
      return data.pn ? data.pn.replace(/@.*$/, '') : null
    } catch (err) {
      this.log.debug(`lidToPhone failed: ${(err as Error).message}`)
      return null
    }
  }

  async getSession(session: string): Promise<WhatsappSessionInfo | null> {
    try {
      return toInfo(await this.call<WahaSession>('GET', `/api/sessions/${enc(session)}`))
    } catch (err) {
      if (err instanceof WhatsappError && err.status === 404) return null
      throw err
    }
  }

  async connectSession(session: string): Promise<WhatsappSessionInfo> {
    let info = await this.getSession(session)
    if (!info) {
      await this.call('POST', '/api/sessions', { name: session })
      info = { status: 'STOPPED', phone: null, pushName: null }
    }
    if (info.status === 'STOPPED' || info.status === 'FAILED') {
      return toInfo(await this.call<WahaSession>('POST', `/api/sessions/${enc(session)}/start`))
    }
    return info
  }

  async logoutSession(session: string): Promise<void> {
    await this.call('POST', `/api/sessions/${enc(session)}/logout`)
  }

  async qrImage(session: string): Promise<Buffer | null> {
    const res = await this.fetchWaha('GET', `/api/${enc(session)}/auth/qr?format=image`, undefined, 'image/png')
    if (!res.ok) return null
    if (!(res.headers.get('content-type') ?? '').startsWith('image/')) return null
    return Buffer.from(await res.arrayBuffer())
  }
}
