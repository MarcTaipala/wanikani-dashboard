import { useLiveQuery } from 'dexie-react-hooks'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { WaniKaniClient } from '../api/client'
import { getDb } from '../db/db'
import { describeError } from '../lib/errors'
import { useSettings, useToken } from '../settings/hooks'
import { syncAll } from './sync'
import { initialSyncState, SyncContext, type SyncState } from './syncContext'

/**
 * Owns the API client for the current token and keeps the local cache fresh:
 * syncs on connect and app load, every N minutes while the page is visible,
 * and when the page comes back into view after the data has gone stale.
 */
export function SyncProvider({ children }: { children: ReactNode }) {
  const [token] = useToken()
  const [{ syncIntervalMinutes }] = useSettings()
  const client = useMemo(() => (token ? new WaniKaniClient(token) : null), [token])
  const [state, setState] = useState<SyncState>(initialSyncState)

  // Results from a sync started with an old token must not land after the token changed.
  const clientRef = useRef(client)
  const lastSyncAt = useLiveQuery(() => getDb().getMeta('lastSyncAt'), [])
  const lastSyncRef = useRef(lastSyncAt)
  // A rejected token fails every time; wait for a new one instead of retrying.
  const tokenRejectedRef = useRef(false)
  useEffect(() => {
    clientRef.current = client
    lastSyncRef.current = lastSyncAt
    tokenRejectedRef.current = state.error?.invalidToken ?? false
  })

  const syncNow = useCallback(async () => {
    if (!client) return
    setState((s) => ({ ...s, status: 'syncing', progress: null, error: null }))
    try {
      const result = await syncAll(client, getDb(), {
        onProgress: (progress) => {
          if (clientRef.current === client) setState((s) => ({ ...s, progress }))
        },
      })
      if (clientRef.current === client) {
        setState({ status: 'idle', progress: null, lastResult: result, error: null })
      }
    } catch (error) {
      if (clientRef.current === client) {
        setState((s) => ({ ...s, status: 'error', progress: null, error: describeError(error) }))
      }
    }
  }, [client])

  // New token (connect, replace) or app load: sync straight away. No token: reset.
  useEffect(() => {
    if (client) void syncNow()
    else setState(initialSyncState)
  }, [client, syncNow])

  // Periodic sync while visible, plus a catch-up when the tab comes back.
  useEffect(() => {
    if (!client || syncIntervalMinutes === 0) return
    const intervalMs = syncIntervalMinutes * 60_000
    const isStale = () => {
      const last = lastSyncRef.current
      return !last || Date.now() - Date.parse(last) >= intervalMs
    }
    const tick = () => {
      if (document.visibilityState === 'visible' && isStale() && !tokenRejectedRef.current) void syncNow()
    }
    const id = window.setInterval(tick, Math.min(intervalMs, 60_000))
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [client, syncIntervalMinutes, syncNow])

  const value = useMemo(() => ({ ...state, syncNow }), [state, syncNow])
  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>
}
