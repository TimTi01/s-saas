import { t } from '@/i18n'

/** Digits only. Used to detect duplicate customers regardless of formatting. */
export function phoneKey(phone: string): string {
  return phone.replace(/\D/g, '')
}

/** Returns an error message, or null if the number looks valid. */
export function validatePhone(phone: string): string | null {
  const trimmed = phone.trim()
  if (!trimmed) return t('Phone number is required.')
  if (!/^\+?[\d\s\-().]+$/.test(trimmed)) {
    return t('Use digits only, with an optional leading + (e.g. +61 412 345 678).')
  }
  const digits = phoneKey(trimmed).length
  if (digits < 7 || digits > 15) return t('Phone number must have 7 to 15 digits.')
  return null
}

export function normalizePhone(phone: string): string {
  const trimmed = phone.trim()
  const digits = phoneKey(trimmed)
  return trimmed.startsWith('+') ? `+${digits}` : digits
}

export function displayPhone(phone: string): string {
  if (!phone.startsWith('+')) return phone
  const digits = phone.slice(1)
  if (digits.startsWith('61') && digits.length === 11) {
    return `+61 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`
  }
  if (digits.startsWith('66') && digits.length === 11) {
    return `+66 ${digits.slice(2, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`
  }
  return phone
}
