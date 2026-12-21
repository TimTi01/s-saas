import { useSyncExternalStore } from 'react'
import { setTimezone } from '@/lib/format'
import { api, ApiError } from '@/api/client'
import type {
  Company,
  CompanySettings,
  Conversation,
  Customer,
  Lead,
  LeadEvent,
  Message,
  User,
  AppNotification,
} from './types'

/**
 * Client-side copy of the signed-in company's data. The backend is the source
 * of truth: this store loads one snapshot, polls for changes (cheap, thanks to
 * the revision number) and lets services patch it optimistically.
 */
export interface Snapshot {
  revision: number
  user: User
  company: Company
  settings: CompanySettings
  /** The service time zone (an IANA name). */
  timezone?: string
  customers: Customer[]
  conversations: Conversation[]
  messages: Message[]
  leads: Lead[]
  leadEvents: LeadEvent[]
  notifications: AppNotification[]
}

export type Phase = 'loading' | 'anonymous' | 'ready' | 'failed'

export interface StoreState {
  phase: Phase
  snapshot: Snapshot | null
  /** True while the server cannot be reached; the last known data stays visible. */
  offline: boolean
  failure: string | null
}

type SnapshotResponse = ({ changed: false; revision: number } | ({ changed: true } & Snapshot))

const POLL_MS = 4000

let state: StoreState = { phase: 'loading', snapshot: null, offline: false, failure: null }
const listeners = new Set<() => void>()

function set(next: Partial<StoreState>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

export function getState(): StoreState {
  return state
}

export function useStore(): StoreState {
  return useSyncExternalStore(subscribe, getState)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

async function load(force: boolean): Promise<void> {
  const rev = state.snapshot?.revision
  try {
    const data = await api<SnapshotResponse>(
      'GET',
      `/snapshot${!force && rev !== undefined ? `?rev=${rev}` : ''}`,
    )
    if (!data.changed) {
      if (state.offline) set({ offline: false })
      return
    }
    const { changed: _changed, ...snapshot } = data
    if (snapshot.timezone) setTimezone(snapshot.timezone)
    set({ phase: 'ready', snapshot, offline: false, failure: null })
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      set({ phase: 'anonymous', snapshot: null, offline: false, failure: null })
    } else if (state.snapshot) {
      set({ offline: true })
    } else {
      set({ phase: 'failed', failure: err instanceof Error ? err.message : 'Could not load data.' })
    }
  }
}

// Refreshes run one after another, so a refresh asked for after a change can
// never be answered with older data by a poll that started earlier.
let chain: Promise<void> = Promise.resolve()
let queued = 0

/** Reloads the data. `force` skips the "nothing changed" shortcut. */
export function refresh(force = false): Promise<void> {
  queued += 1
  const run = chain.then(() => load(force)).finally(() => {
    queued -= 1
  })
  chain = run.catch(() => undefined)
  return run
}

/** Changes the local copy at once, before the server has answered (used for drag and drop). */
export function patchSnapshot(fn: (s: Snapshot) => Snapshot): void {
  if (state.snapshot) set({ snapshot: fn(state.snapshot) })
}

/** Forget everything after logging out. */
export function clearSession(): void {
  set({ phase: 'anonymous', snapshot: null, offline: false, failure: null })
}

export function retryLoading(): void {
  set({ phase: 'loading', failure: null })
  void refresh(true)
}

// Start: find out whether a session exists, then keep the data fresh.
void refresh(true)
setInterval(() => {
  if (state.phase === 'ready' && !document.hidden && queued === 0) void refresh()
}, POLL_MS)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && state.phase === 'ready') void refresh()
})
