import type { Assignment, AssignmentData, ReviewStatistic, ReviewStatisticData } from '../api/types'
import type { StudyEvent } from '../db/db'

export interface StatDelta {
  reviews: number
  meaningIncorrect: number
  readingIncorrect: number
}

const ZERO_STATS = {
  meaning_correct: 0,
  meaning_incorrect: 0,
  reading_correct: 0,
  reading_incorrect: 0,
}

/**
 * Compare two snapshots of one subject's review statistics.
 *
 * Each completed review adds 1 to `meaning_correct` (and to `reading_correct`
 * for kanji and vocabulary) and adds every wrong answer given along the way to
 * the `*_incorrect` counts. So the number of reviews is the larger of the two
 * correct-count increases, and the mistakes are the incorrect-count increases.
 *
 * Returns null when nothing review-related changed. Negative deltas (from a
 * WaniKani reset) are treated as no change rather than as negative reviews.
 */
export function diffReviewStatistic(
  prev: Pick<ReviewStatisticData, keyof typeof ZERO_STATS> | undefined,
  next: Pick<ReviewStatisticData, keyof typeof ZERO_STATS>,
): StatDelta | null {
  const before = prev ?? ZERO_STATS
  const meaningCorrect = Math.max(0, next.meaning_correct - before.meaning_correct)
  const readingCorrect = Math.max(0, next.reading_correct - before.reading_correct)
  const meaningIncorrect = Math.max(0, next.meaning_incorrect - before.meaning_incorrect)
  const readingIncorrect = Math.max(0, next.reading_incorrect - before.reading_incorrect)

  const reviews = Math.max(meaningCorrect, readingCorrect)
  if (reviews === 0 && meaningIncorrect === 0 && readingIncorrect === 0) return null
  return { reviews, meaningIncorrect, readingIncorrect }
}

/**
 * Turn the review statistics and assignments that changed in one sync into
 * study events, using the cached copies from before the sync as the baseline.
 */
export function buildStudyEvents(input: {
  changedStats: readonly ReviewStatistic[]
  previousStats: ReadonlyMap<number, ReviewStatisticData>
  changedAssignments: readonly Assignment[]
  previousAssignments: ReadonlyMap<number, AssignmentData>
  detectedAt: string
}): StudyEvent[] {
  const changedAssignmentBySubject = new Map<number, AssignmentData>()
  for (const a of input.changedAssignments) changedAssignmentBySubject.set(a.data.subject_id, a.data)

  const events: StudyEvent[] = []
  for (const stat of input.changedStats) {
    const subjectId = stat.data.subject_id
    const delta = diffReviewStatistic(input.previousStats.get(subjectId), stat.data)
    if (!delta) continue

    const before = input.previousAssignments.get(subjectId)
    const after = changedAssignmentBySubject.get(subjectId)

    events.push({
      subjectId,
      subjectType: stat.data.subject_type,
      at: stat.data_updated_at ?? input.detectedAt,
      detectedAt: input.detectedAt,
      ...delta,
      srsBefore: after ? (before?.srs_stage ?? null) : null,
      srsAfter: after ? after.srs_stage : null,
      source: 'live',
    })
  }
  return events
}

// ---- Reconstructing history from before tracking started -------------------

/** How far before the first sync to reconstruct reviews. */
export const BACKFILL_DAYS = 14

/**
 * Wrong answers in a subject's most recent review, worked out from its stats.
 *
 * - No correct answers yet: the item has no part of this kind (radical reading).
 * - Exactly one completed review: every wrong answer so far belongs to it, so
 *   the count is exact.
 * - Later reviews: a clean review always extends the current streak to 2 or
 *   more, so a streak of 1 or less means at least one wrong answer. The exact
 *   count is unknown; 1 is reported as the lower bound.
 */
export function missedInLastReview(correct: number, incorrect: number, currentStreak: number): number {
  if (correct <= 0) return 0
  if (correct === 1) return incorrect
  return currentStreak <= 1 ? 1 : 0
}

/**
 * Rebuild one event per subject whose most recent review falls in the
 * `BACKFILL_DAYS` before `until`. WaniKani keeps no review history, so earlier
 * reviews of the same subject in that window can't be recovered; review counts
 * from backfill are a lower bound.
 */
export function buildBackfillEvents(input: {
  stats: readonly ReviewStatistic[]
  until: string
  detectedAt: string
  days?: number
}): StudyEvent[] {
  const until = Date.parse(input.until)
  const from = until - (input.days ?? BACKFILL_DAYS) * 86_400_000
  const events: StudyEvent[] = []

  for (const stat of input.stats) {
    const at = stat.data_updated_at
    if (!at) continue
    const time = Date.parse(at)
    if (time < from || time >= until) continue
    const d = stat.data
    if (d.meaning_correct + d.reading_correct === 0) continue

    events.push({
      subjectId: d.subject_id,
      subjectType: d.subject_type,
      at,
      detectedAt: input.detectedAt,
      reviews: 1,
      meaningIncorrect: missedInLastReview(d.meaning_correct, d.meaning_incorrect, d.meaning_current_streak),
      readingIncorrect: missedInLastReview(d.reading_correct, d.reading_incorrect, d.reading_current_streak),
      srsBefore: null,
      srsAfter: null,
      source: 'backfill',
    })
  }
  return events
}

/** Latest `data_updated_at` among resources, used as the next `updated_after` cursor. */
export function latestUpdatedAt(
  resources: readonly { data_updated_at: string | null }[],
  fallback?: string,
): string | undefined {
  let latest = fallback
  for (const r of resources) {
    if (r.data_updated_at && (!latest || Date.parse(r.data_updated_at) > Date.parse(latest))) {
      latest = r.data_updated_at
    }
  }
  return latest
}
