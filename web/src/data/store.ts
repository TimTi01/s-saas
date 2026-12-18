import { useSyncExternalStore } from 'react'
import { createSeed, DATA_VERSION } from './seed'
import type { AppState } from './types'

/**
 * Tiny external store persisted to localStorage. It stands in for the backend
 * until a real API exists: services/ is the only layer that mutates it.
 */
const STORAGE_KEY = 'ai-sales-assistant:data'

type Listener = () => void
const listeners = new Set<Listener>()

function load(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppState
      if (parsed.version === DATA_VERSION) return parsed
    }
  } catch {
    // Corrupted or unavailable storage: fall back to fresh demo data.
  }
  return createSeed()
}

let state: AppState = load()

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage full or blocked: keep working in memory.
  }
}

function emit() {
  listeners.forEach((l) => l())
}

export function getState(): AppState {
  return state
}

export function updateState(updater: (s: AppState) => AppState): void {
  state = updater(state)
  persist()
  emit()
}

export function resetDemoData(): void {
  state = createSeed(Date.now(), state.sessionUserId)
  persist()
  emit()
}

function subscribe(listener: Listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState)
}

// Keep several open tabs in sync.
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) {
    state = load()
    emit()
  }
})
