import { toast } from 'sonner'
import { ApiError } from '@/api/client'
import { t } from '@/i18n'

export function errorMessage(err: unknown): string {
  return err instanceof ApiError ? t(err.message) : t('Something went wrong. Please try again.')
}

export function reportError(err: unknown): void {
  toast.error(errorMessage(err))
}

/** Runs an action and shows a toast if it fails. For buttons that have nothing else to update. */
export function run(action: Promise<unknown>): void {
  action.catch(reportError)
}
