// The daily check-in as the service worker runs it in the background, with no
// page open. The page mirrors what it needs into IndexedDB (workerConfig),
// because a service worker can't read localStorage.
import { WaniKaniClient } from '../api/client'
import type { WaniKaniDb } from '../db/db'
import { localTime } from '../lib/time'
import { dayKey } from '../stats/activity'
import { dailyMessage } from './messages'

/** Periodic Background Sync tag for the daily check-in. */
export const CHECKIN_TAG = 'daily-checkin'

export type CheckinResult =
  | { status: 'disabled' | 'too-early' | 'already-sent' }
  | { status: 'send'; title: string; body: string }

/** Did the learner review or do lessons today? Asks WaniKani directly. */
export async function studiedTodayOnWaniKani(client: WaniKaniClient, timeZone: string, now: number): Promise<boolean> {
  const today = dayKey(now, timeZone)
  const since = new Date(now - 24 * 60 * 60 * 1000).toISOString()
  const [stats, assignments] = await Promise.all([
    client.getReviewStatistics({ updated_after: since }),
    client.getAssignments({ updated_after: since, started: true }),
  ])
  return (
    stats.data.some((s) => s.data_updated_at && dayKey(s.data_updated_at, timeZone) === today) ||
    assignments.data.some((a) => a.data.started_at && dayKey(a.data.started_at, timeZone) === today)
  )
}

/**
 * Decide whether to send today's check-in, and what it says. Records the day
 * as sent, shared with the page, so the same day never notifies twice.
 */
export async function runBackgroundCheckin(
  db: WaniKaniDb,
  now: number,
  makeClient: (token: string) => WaniKaniClient = (t) => new WaniKaniClient(t, { maxRetries: 2 }),
): Promise<CheckinResult> {
  const config = await db.getMeta('workerConfig')
  if (!config?.enabled || !config.token) return { status: 'disabled' }
  if (localTime(now, config.timeZone) < config.dailyTime) return { status: 'too-early' }

  const today = dayKey(now, config.timeZone)
  if ((await db.getMeta('dailyNotifiedKey')) === today) return { status: 'already-sent' }

  const studied = await studiedTodayOnWaniKani(makeClient(config.token), config.timeZone, now)
  await db.setMeta('dailyNotifiedKey', today)
  return { status: 'send', ...dailyMessage(studied, today, config.name) }
}
