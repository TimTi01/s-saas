import { api } from '@/api/client'

export type WhatsappState = 'NOT_CONNECTED' | 'STOPPED' | 'STARTING' | 'SCAN_QR_CODE' | 'WORKING' | 'FAILED' | string

export interface WhatsappConnection {
  status: WhatsappState
  /** Linked account number, digits only. */
  phone: string | null
  pushName: string | null
}

export const getWhatsappStatus = () => api<WhatsappConnection>('GET', '/whatsapp/status')
export const connectWhatsapp = () => api<WhatsappConnection>('POST', '/whatsapp/connect')
export const disconnectWhatsapp = () => api<{ ok: true }>('POST', '/whatsapp/disconnect')
