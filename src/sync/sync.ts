import type { PageProgress, WaniKaniClient } from '../api/client'
import type { AssignmentData, ReviewStatisticData } from '../api/types'
import type { MetaKey, WaniKaniDb } from '../db/db'
import { buildBackfillEvents, buildStudyEvents, latestUpdatedAt } from './diff'

export type SyncPhase =
  | 'user'
  | 'subjects'
  | 'assignments'
  | 'review_statistics'
  | 'level_progressions'
  | 'summary'
  | 'saving'

export interface SyncProgress {
  phase: SyncPhase
  fetched?: number
  total?: number
}

export interface SyncOptions {
  onProgress?: (progress: SyncProgress) => void
  signal?: AbortSignal
  now?: () => Date
}

export interface SyncResult {
  /** True when there was no cached baseline, so no study events could be derived. */
  firstSync: boolean
  /** True when the token belonged to a different account and the cache was wiped. */
  accountChanged: boolean
  requests: number
  changed: {
    subjects: number
    assignments: number
    reviewStatistics: number
    levelProgressions: number
  }
  newEvents: number
  /** Events reconstructed for the weeks before tracking started (first time only). */
  backfilledEvents: number
  startedAt: string
  finishedAt: string
}

type CursorKey = Extract<MetaKey, `cursor:${string}`>

/**
 * Download everything that changed since the last sync, store it, and log study
 * events derived from the changes. The first sync downloads everything and only
 * sets the baseline; events start from the second sync onward.
 *
 * Only one sync runs at a time, across tabs where the browser supports Web Locks.
 */
export function syncAll(client: WaniKaniClient, db: WaniKaniDb, options: SyncOptions = {}): Promise<SyncResult> {
  return runExclusive(db, () => doSync(client, db, options))
}

async function doSync(client: WaniKaniClient, db: WaniKaniDb, options: SyncOptions): Promise<SyncResult> {
  const now = options.now ?? (() => new Date())
  const { signal } = options
  const report = options.onProgress ?? (() => undefined)
  const startedAt = now().toISOString()
  const requestsBefore = client.requestCount
  const pageProgress = (phase: SyncPhase) => (p: PageProgress) =>
    report({ phase, fetched: p.fetched, total: p.total })

  // 1. Who is this? A different account means the cache is someone else's.
  report({ phase: 'user' })
  const user = await client.getUser(signal)
  const cachedUserId = await db.getMeta('userId')
  const accountChanged = cachedUserId !== undefined && cachedUserId !== user.data.id
  if (accountChanged) await db.clearAll()
  await db.transaction('rw', db.meta, async () => {
    await db.setMeta('userId', user.data.id)
    await db.setMeta('user', user.data)
  })

  const baselineAt = await db.getMeta('baselineAt')
  const firstSync = baselineAt === undefined
  const cursor = (key: CursorKey) => db.getMeta(key)

  // 2. Subjects: reference data, no diffing needed.
  report({ phase: 'subjects' })
  const subjectsCursor = await cursor('cursor:subjects')
  const subjects = await client.getSubjects(
    { updated_after: subjectsCursor },
    pageProgress('subjects'),
    signal,
  )

  // 3. Level progressions.
  report({ phase: 'level_progressions' })
  const levelCursor = await cursor('cursor:level_progressions')
  const levels = await client.getLevelProgressions(
    { updated_after: levelCursor },
    pageProgress('level_progressions'),
    signal,
  )

  // 4. Assignments and review statistics, which are diffed together.
  report({ phase: 'assignments' })
  const assignmentsCursor = await cursor('cursor:assignments')
  const assignments = await client.getAssignments(
    { updated_after: assignmentsCursor },
    pageProgress('assignments'),
    signal,
  )

  report({ phase: 'review_statistics' })
  const statsCursor = await cursor('cursor:review_statistics')
  const stats = await client.getReviewStatistics(
    { updated_after: statsCursor },
    pageProgress('review_statistics'),
    signal,
  )

  // 5. Summary: what's due now and over the next 24 hours.
  report({ phase: 'summary' })
  const summary = await client.getSummary(signal)

  // 6. Save everything in one transaction, so data and cursors never disagree.
  report({ phase: 'saving' })
  const detectedAt = now().toISOString()
  let newEvents = 0
  let backfilledEvents = 0

  await db.transaction(
    'rw',
    [db.subjects, db.levelProgressions, db.assignments, db.reviewStatistics, db.events, db.meta],
    async () => {
      // Reconstruct the weeks before tracking started, once per account. On the
      // first sync that's the fresh download; for an account connected before
      // backfill existed, the cached stats untouched since the baseline are
      // still exactly what they were then.
      if (!(await db.getMeta('backfillDoneAt'))) {
        const until = baselineAt ?? detectedAt
        const source = firstSync ? stats.data : await db.reviewStatistics.toArray()
        const events = buildBackfillEvents({ stats: source, until, detectedAt })
        if (events.length) await db.events.bulkAdd(events)
        backfilledEvents = events.length
        await db.setMeta('backfillDoneAt', detectedAt)
      }

      if (!firstSync) {
        const previousStats = new Map<number, ReviewStatisticData>()
        const prevStatRows = await db.reviewStatistics.bulkGet(stats.data.map((s) => s.id))
        for (const row of prevStatRows) if (row) previousStats.set(row.data.subject_id, row.data)

        const previousAssignments = new Map<number, AssignmentData>()
        const prevAssignmentRows = await db.assignments.bulkGet(assignments.data.map((a) => a.id))
        for (const row of prevAssignmentRows) if (row) previousAssignments.set(row.data.subject_id, row.data)

        const events = buildStudyEvents({
          changedStats: stats.data,
          previousStats,
          changedAssignments: assignments.data,
          previousAssignments,
          detectedAt,
        })
        if (events.length) await db.events.bulkAdd(events)
        newEvents = events.length
      }

      await db.subjects.bulkPut(subjects.data)
      await db.levelProgressions.bulkPut(levels.data)
      await db.assignments.bulkPut(assignments.data)
      await db.reviewStatistics.bulkPut(stats.data)

      await setCursor(db, 'cursor:subjects', latestUpdatedAt(subjects.data, subjectsCursor))
      await setCursor(db, 'cursor:level_progressions', latestUpdatedAt(levels.data, levelCursor))
      await setCursor(db, 'cursor:assignments', latestUpdatedAt(assignments.data, assignmentsCursor))
      await setCursor(db, 'cursor:review_statistics', latestUpdatedAt(stats.data, statsCursor))

      await db.setMeta('summary', summary.data)
      if (firstSync) await db.setMeta('baselineAt', detectedAt)
      await db.setMeta('lastSyncAt', detectedAt)
    },
  )

  return {
    firstSync,
    accountChanged,
    requests: client.requestCount - requestsBefore,
    changed: {
      subjects: subjects.data.length,
      assignments: assignments.data.length,
      reviewStatistics: stats.data.length,
      levelProgressions: levels.data.length,
    },
    newEvents,
    backfilledEvents,
    startedAt,
    finishedAt: now().toISOString(),
  }
}

async function setCursor(db: WaniKaniDb, key: CursorKey, value: string | undefined): Promise<void> {
  if (value) await db.setMeta(key, value)
}

// ---- One sync at a time -----------------------------------------------------

const inFlight = new WeakMap<WaniKaniDb, Promise<SyncResult>>()

/** Resolves once any sync running on this database has finished (successfully or not). */
export async function waitForSync(db: WaniKaniDb): Promise<void> {
  await inFlight.get(db)?.catch(() => undefined)
}

function runExclusive(db: WaniKaniDb, task: () => Promise<SyncResult>): Promise<SyncResult> {
  // Within this page: a second caller joins the sync that is already running.
  const running = inFlight.get(db)
  if (running) return running

  // Across tabs: queue behind another tab's sync where Web Locks exist.
  const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined
  const run = (locks ? locks.request(`wanikani-dashboard-sync:${db.name}`, task) : task()).finally(() => {
    inFlight.delete(db)
  })
  inFlight.set(db, run)
  return run
}
