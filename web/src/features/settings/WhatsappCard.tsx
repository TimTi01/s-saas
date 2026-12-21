import { Loader2, LogOut, QrCode, Smartphone } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { reportError } from '@/lib/errors'
import { displayPhone } from '@/lib/phone'
import {
  connectWhatsapp,
  disconnectWhatsapp,
  getWhatsappStatus,
  type WhatsappConnection,
} from '@/services/whatsapp.service'
import { t } from '@/i18n'

const LABEL: Record<string, () => string> = {
  NOT_CONNECTED: () => t('Not connected'),
  STOPPED: () => t('Not connected'),
  STARTING: () => t('Starting…'),
  SCAN_QR_CODE: () => t('Waiting for the QR scan'),
  WORKING: () => t('Connected'),
  FAILED: () => t('Connection failed'),
}

/** Link or unlink the company's own WhatsApp number. */
export function WhatsappCard() {
  const [conn, setConn] = useState<WhatsappConnection | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [qrTick, setQrTick] = useState(0)
  const [qrFailed, setQrFailed] = useState(false)

  const load = useCallback(async () => {
    try {
      setConn(await getWhatsappStatus())
    } catch (err) {
      reportError(err)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const status = conn?.status ?? 'NOT_CONNECTED'
  const waiting = status === 'STARTING' || status === 'SCAN_QR_CODE'

  // While the number is being linked, check often and renew the QR code (WhatsApp rotates it).
  useEffect(() => {
    if (!waiting) return
    const poll = setInterval(() => void load(), 3000)
    const qr = setInterval(() => setQrTick((t) => t + 1), 15_000)
    return () => {
      clearInterval(poll)
      clearInterval(qr)
    }
  }, [waiting, load])

  async function connect() {
    setBusy(true)
    try {
      setConn(await connectWhatsapp())
      setQrFailed(false)
      setQrTick((t) => t + 1)
    } catch (err) {
      reportError(err)
    } finally {
      setBusy(false)
    }
  }

  async function disconnect() {
    setBusy(true)
    try {
      await disconnectWhatsapp()
      setConfirming(false)
      toast.success(t('WhatsApp was disconnected. You can connect another account now.'))
      await load()
    } catch (err) {
      reportError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="size-4" /> WhatsApp
          <Badge variant={status === 'WORKING' ? 'default' : 'secondary'}>{LABEL[status]?.() ?? status}</Badge>
        </CardTitle>
        <CardDescription>
          {t('The WhatsApp number your customers write to. The AI assistant and your managers answer from it.')}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {status === 'WORKING' && (
          <p className="text-sm">
            {t('Connected account:')} <strong>{conn?.phone ? displayPhone(`+${conn.phone}`) : t('unknown number')}</strong>
            {conn?.pushName ? ` (${conn.pushName})` : ''}
          </p>
        )}

        {status === 'SCAN_QR_CODE' && (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            {qrFailed ? (
              <p className="text-sm text-muted-foreground">{t('The QR code is not ready yet…')}</p>
            ) : (
              <img
                key={qrTick}
                src={`/api/whatsapp/qr?t=${qrTick}`}
                alt={t('WhatsApp QR code')}
                onError={() => setQrFailed(true)}
                onLoad={() => setQrFailed(false)}
                className="size-56 rounded-lg border bg-white p-2"
              />
            )}
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>{t('Open WhatsApp on the phone of the number you want to use.')}</li>
              <li>{t('Tap Settings (or the ⋮ menu) → Linked devices → Link a device.')}</li>
              <li>{t('Point the phone at this code. It renews itself every few seconds.')}</li>
            </ol>
          </div>
        )}

        {status === 'STARTING' && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> {t('Preparing the connection…')}
          </p>
        )}

        {status === 'FAILED' && (
          <p className="text-sm text-destructive">
            {t('The connection failed. Press the button to try again; if it keeps failing, disconnect and connect again.')}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {(status === 'NOT_CONNECTED' || status === 'STOPPED' || status === 'FAILED') && (
            <Button onClick={connect} disabled={busy}>
              <QrCode /> {t('Connect WhatsApp')}
            </Button>
          )}
          {(status === 'WORKING' || status === 'SCAN_QR_CODE' || status === 'FAILED') &&
            (confirming ? (
              <>
                <Button variant="destructive" onClick={disconnect} disabled={busy}>
                  {t('Yes, disconnect')}
                </Button>
                <Button variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
                  {t('Cancel')}
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={() => setConfirming(true)} disabled={busy}>
                <LogOut /> {t('Disconnect')}
              </Button>
            ))}
        </div>
        {confirming && (
          <p className="text-sm text-muted-foreground">
            {t('The AI will stop answering until a number is connected again. Your chats and customers are kept.')}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
