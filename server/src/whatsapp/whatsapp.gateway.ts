export interface WhatsappSessionInfo {
  /** WAHA states: STOPPED, STARTING, SCAN_QR_CODE, WORKING, FAILED. */
  status: string
  /** Number of the linked WhatsApp account, digits only. */
  phone: string | null
  pushName: string | null
}

/**
 * What the app needs from a WhatsApp connection. WAHA implements it now; the
 * official WhatsApp Business API can implement the same interface later.
 * Every call names the session (one per company), so companies never share a number.
 */
export abstract class WhatsappGateway {
  abstract sendText(session: string, chatId: string, text: string): Promise<{ id: string | null }>
  /** Sends a photo, video or file. Throws WhatsappError if the provider refuses it. */
  abstract sendMedia(
    session: string,
    chatId: string,
    media: { kind: 'image' | 'audio' | 'video' | 'file'; mimetype: string; filename: string; data: Buffer },
    caption: string,
  ): Promise<{ id: string | null }>
  /** Best effort: marks the chat as read. */
  abstract sendSeen(session: string, chatId: string): Promise<void>
  abstract startTyping(session: string, chatId: string): Promise<void>
  abstract stopTyping(session: string, chatId: string): Promise<void>
  /** Finds the chat id for a phone number, or null if the number is not on WhatsApp. */
  abstract resolveChatId(session: string, phone: string): Promise<string | null>
  /** Finds the phone number behind a @lid chat id, or null if unknown. */
  abstract lidToPhone(session: string, lid: string): Promise<string | null>

  /** The session, or null if it does not exist yet. Throws WhatsappError if the provider is unreachable. */
  abstract getSession(session: string): Promise<WhatsappSessionInfo | null>
  /** Creates the session if needed and starts it, so that a QR code becomes available. */
  abstract connectSession(session: string): Promise<WhatsappSessionInfo>
  /** Unlinks the WhatsApp account from the session. */
  abstract logoutSession(session: string): Promise<void>
  /** The current QR code as a PNG, or null when there is none (already linked, or not ready yet). */
  abstract qrImage(session: string): Promise<Buffer | null>
}

export class WhatsappError extends Error {
  readonly status: number | null
  constructor(message: string, status: number | null = null) {
    super(message)
    this.status = status
  }
}
