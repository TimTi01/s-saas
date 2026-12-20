/**
 * What the app needs from a WhatsApp connection. WAHA implements it now; the
 * official WhatsApp Business API can implement the same interface later.
 */
export abstract class WhatsappGateway {
  abstract sendText(chatId: string, text: string): Promise<{ id: string | null }>
  /** Sends a photo, video or file. Throws WhatsappError if the provider refuses it. */
  abstract sendMedia(
    chatId: string,
    media: { kind: 'image' | 'audio' | 'video' | 'file'; mimetype: string; filename: string; data: Buffer },
    caption: string,
  ): Promise<{ id: string | null }>
  /** Best effort: marks the chat as read. */
  abstract sendSeen(chatId: string): Promise<void>
  abstract startTyping(chatId: string): Promise<void>
  abstract stopTyping(chatId: string): Promise<void>
  /** Finds the chat id for a phone number, or null if the number is not on WhatsApp. */
  abstract resolveChatId(phone: string): Promise<string | null>
  /** Finds the phone number behind a @lid chat id, or null if unknown. */
  abstract lidToPhone(lid: string): Promise<string | null>
  /** Current state of the WhatsApp session, for the status banner. */
  abstract sessionStatus(): Promise<{ configured: boolean; status: string | null; error?: string }>
}

export class WhatsappError extends Error {}
