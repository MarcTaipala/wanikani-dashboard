import { useMeta } from '../db/hooks'
import { formatRelative } from '../lib/format'
import { useNow } from '../lib/useNow'
import { describeProgress } from '../sync/progress'
import { useSync } from '../sync/syncContext'

/** Compact sync indicator with a "Sync now" button, for the header. */
export function SyncStatus() {
  const { status, progress, error, syncNow } = useSync()
  const lastSyncAt = useMeta('lastSyncAt')
  const now = useNow()

  let text: string
  if (status === 'syncing') text = `Syncing: ${describeProgress(progress)}`
  else if (status === 'error') text = error?.invalidToken ? 'Token rejected' : 'Sync failed'
  else text = lastSyncAt ? `Synced ${formatRelative(lastSyncAt, now)}` : 'Not synced yet'

  return (
    <div className="sync-status" data-status={status}>
      <span className="sync-dot" aria-hidden="true" />
      <span className="sync-text" role="status" aria-live="polite" title={error?.message}>
        {text}
      </span>
      <button
        type="button"
        className="button small ghost"
        onClick={() => void syncNow()}
        disabled={status === 'syncing'}
      >
        Sync now
      </button>
    </div>
  )
}
