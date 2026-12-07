import { createContext, useContext } from 'react'
import type { FriendlyError } from '../lib/errors'
import type { SyncProgress, SyncResult } from './sync'

export interface SyncState {
  status: 'idle' | 'syncing' | 'error'
  progress: SyncProgress | null
  lastResult: SyncResult | null
  error: FriendlyError | null
}

export interface SyncContextValue extends SyncState {
  /** Start a sync now, or join the one already running. */
  syncNow: () => Promise<void>
}

export const initialSyncState: SyncState = {
  status: 'idle',
  progress: null,
  lastResult: null,
  error: null,
}

export const SyncContext = createContext<SyncContextValue | null>(null)

export function useSync(): SyncContextValue {
  const value = useContext(SyncContext)
  if (!value) throw new Error('useSync must be used inside <SyncProvider>.')
  return value
}
