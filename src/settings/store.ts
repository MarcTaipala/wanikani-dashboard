import { parseSettings, parseToken, SETTINGS_KEY, TOKEN_KEY, type Settings } from './settings'

type Listener = () => void

export interface Store<T> {
  get(): T
  set(value: T): void
  subscribe(listener: Listener): () => void
}

/**
 * A value persisted under one localStorage key. Changes made in another tab
 * arrive through the `storage` event and notify subscribers here too.
 */
export function createLocalStore<T>(options: {
  key: string
  parse: (raw: string | null) => T
  serialize: (value: T) => string | null
  storage?: Storage
  events?: Pick<Window, 'addEventListener' | 'removeEventListener'>
}): Store<T> {
  const { key, parse, serialize } = options
  const storage = options.storage ?? globalThis.localStorage
  const events = options.events ?? (typeof window !== 'undefined' ? window : undefined)
  const listeners = new Set<Listener>()

  const read = (): T => {
    try {
      return parse(storage.getItem(key))
    } catch {
      return parse(null)
    }
  }
  let current = read()

  const notify = () => listeners.forEach((l) => l())

  const onStorage = (event: Event) => {
    const { key: changedKey } = event as StorageEvent
    // A null key means storage was cleared.
    if (changedKey !== key && changedKey !== null) return
    current = read()
    notify()
  }

  return {
    get: () => current,
    set(value) {
      const raw = serialize(value)
      try {
        if (raw === null) storage.removeItem(key)
        else storage.setItem(key, raw)
      } catch {
        // Storage can be full or blocked (private mode); keep the value in memory.
      }
      current = value
      notify()
    },
    subscribe(listener) {
      if (listeners.size === 0) events?.addEventListener('storage', onStorage)
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) events?.removeEventListener('storage', onStorage)
      }
    },
  }
}

export const settingsStore: Store<Settings> = createLocalStore({
  key: SETTINGS_KEY,
  parse: parseSettings,
  serialize: (value) => JSON.stringify(value),
})

export const tokenStore: Store<string | null> = createLocalStore({
  key: TOKEN_KEY,
  parse: parseToken,
  serialize: (value) => parseToken(value),
})
