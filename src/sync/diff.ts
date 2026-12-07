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
