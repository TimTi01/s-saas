import { Injectable, Logger } from '@nestjs/common'
import { env } from '../config/env.js'
import { WhatsappError, WhatsappGateway } from './whatsapp.gateway.js'

function messageId(id: unknown): string | null {
  if (typeof id === 'string') return id
  const serialized = (id as { _serialized?: unknown } | undefined)?._serialized
  return typeof serialized === 'string' ? serialized : null
}

@Injectable()
export class WahaGateway extends WhatsappGateway {
  private readonly log = new Logger('WahaGateway')

  private async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    let res: Response
    try {
      res = await fetch(`${env.WAHA_URL}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(env.WAHA_API_KEY ? { 'X-Api-Key': env.WAHA_API_KEY } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      })
    } catch (err) {
      throw new WhatsappError(`WAHA is not reachable at ${env.WAHA_URL}: ${(err as Error).message}`)
    }
    if (!res.ok) {
      const text = (await res.text().catch(() => '')).slice(0, 300)
      throw new WhatsappError(`WAHA answered ${res.status} for ${method} ${path}: ${text}`)
    }
    const text = await res.text()
    return (text ? JSON.parse(text) : {}) as T
  }

  async sendText(chatId: string, text: string): Promise<{ id: string | null }> {
    const data = await this.call<{ id?: unknown }>('POST', '/api/sendText', {
      session: env.WAHA_SESSION,
      chatId,
      text,
    })
    return { id: messageId(data.id) }
  }

  async sendMedia(
    chatId: string,
    media: { kind: 'image' | 'audio' | 'video' | 'file'; mimetype: string; filename: string; data: Buffer },
    caption: string,
  ): Promise<{ id: string | null }> {
    const endpoint =
      media.kind === 'image' ? '/api/sendImage' : media.kind === 'video' ? '/api/sendVideo' : '/api/sendFile'
    const data = await this.call<{ id?: unknown }>('POST', endpoint, {
      session: env.WAHA_SESSION,
      chatId,
      file: { mimetype: media.mimetype, filename: media.filename, data: media.data.toString('base64') },
      ...(caption ? { caption } : {}),
    })
    return { id: messageId(data.id) }
  }

  async sendSeen(chatId: string): Promise<void> {
    await this.call('POST', '/api/sendSeen', { session: env.WAHA_SESSION, chatId }).catch((err) =>
      this.log.debug(`sendSeen failed: ${(err as Error).message}`),
    )
  }

  async startTyping(chatId: string): Promise<void> {
    await this.call('POST', '/api/startTyping', { session: env.WAHA_SESSION, chatId }).catch(
      (err) => this.log.debug(`startTyping failed: ${(err as Error).message}`),
    )
  }

  async stopTyping(chatId: string): Promise<void> {
    await this.call('POST', '/api/stopTyping', { session: env.WAHA_SESSION, chatId }).catch(
      (err) => this.log.debug(`stopTyping failed: ${(err as Error).message}`),
    )
  }

  async resolveChatId(phone: string): Promise<string | null> {
    const digits = phone.replace(/\D/g, '')
    const data = await this.call<{ numberExists?: boolean; chatId?: string | null }>(
      'GET',
      `/api/contacts/check-exists?phone=${digits}&session=${encodeURIComponent(env.WAHA_SESSION)}`,
    )
    return data.numberExists && data.chatId ? data.chatId : null
  }

  async lidToPhone(lid: string): Promise<string | null> {
    try {
      const data = await this.call<{ pn?: string | null }>(
        'GET',
        `/api/${encodeURIComponent(env.WAHA_SESSION)}/lids/${encodeURIComponent(lid)}`,
      )
      return data.pn ? data.pn.replace(/@.*$/, '') : null
    } catch (err) {
      this.log.debug(`lidToPhone failed: ${(err as Error).message}`)
      return null
    }
  }

  async sessionStatus(): Promise<{ configured: boolean; status: string | null; error?: string }> {
    try {
      const data = await this.call<{ status?: string }>(
        'GET',
        `/api/sessions/${encodeURIComponent(env.WAHA_SESSION)}`,
      )
      return { configured: true, status: data.status ?? null }
    } catch (err) {
      return { configured: true, status: null, error: (err as Error).message }
    }
  }
}
