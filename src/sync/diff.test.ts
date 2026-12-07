import { describe, expect, it } from 'vitest'
import { makeAssignment, makeStat } from '../test/fakeApi'
import { buildBackfillEvents, buildStudyEvents, diffReviewStatistic, latestUpdatedAt, missedInLastReview } from './diff'

const counts = (mc: number, mi: number, rc: number, ri: number) => ({
  meaning_correct: mc,
  meaning_incorrect: mi,
  reading_correct: rc,
  reading_incorrect: ri,
})

describe('diffReviewStatistic', () => {
  it('counts one review with no mistakes', () => {
    expect(diffReviewStatistic(counts(3, 0, 3, 0), counts(4, 0, 4, 0))).toEqual({
      reviews: 1,
      meaningIncorrect: 0,
      readingIncorrect: 0,
    })
  })

  it('counts reading mistakes made during a review', () => {
    expect(diffReviewStatistic(counts(3, 1, 3, 0), counts(4, 1, 4, 2))).toEqual({
      reviews: 1,
      meaningIncorrect: 0,
      readingIncorrect: 2,
    })
  })

  it('handles radicals, which have no reading', () => {
    expect(diffReviewStatistic(counts(2, 0, 0, 0), counts(3, 1, 0, 0))).toEqual({
      reviews: 1,
      meaningIncorrect: 1,
      readingIncorrect: 0,
    })
  })

  it('treats a missing previous snapshot as all zeros', () => {
    expect(diffReviewStatistic(undefined, counts(1, 0, 1, 1))).toEqual({
      reviews: 1,
      meaningIncorrect: 0,
      readingIncorrect: 1,
    })
  })

  it('returns null when nothing review-related changed', () => {
    expect(diffReviewStatistic(counts(3, 1, 3, 0), counts(3, 1, 3, 0))).toBeNull()
  })

  it('ignores decreases caused by a reset', () => {
    expect(diffReviewStatistic(counts(9, 4, 9, 4), counts(0, 0, 0, 0))).toBeNull()
  })
})

describe('buildStudyEvents', () => {
  it('creates events for changed stats and attaches SRS movement', () => {
    const events = buildStudyEvents({
      changedStats: [
        makeStat(100, 1, '2026-12-07T10:00:00Z', counts(5, 0, 5, 1)),
        makeStat(101, 2, '2026-12-07T10:01:00Z', counts(2, 0, 2, 0)),
        makeStat(102, 3, '2026-12-07T10:02:00Z', counts(1, 0, 1, 0)),
      ],
      previousStats: new Map([
        [1, makeStat(100, 1, '', counts(4, 0, 4, 0)).data],
        [2, makeStat(101, 2, '', counts(1, 0, 1, 0)).data],
        [3, makeStat(102, 3, '', counts(1, 0, 1, 0)).data],
      ]),
      changedAssignments: [
        makeAssignment(200, 1, '2026-12-07T10:00:00Z', { srs_stage: 3 }),
        makeAssignment(201, 2, '2026-12-07T10:01:00Z', { srs_stage: 5 }),
      ],
      previousAssignments: new Map([
        [1, makeAssignment(200, 1, '', { srs_stage: 4 }).data],
        [2, makeAssignment(201, 2, '', { srs_stage: 4 }).data],
      ]),
      detectedAt: '2026-12-07T11:00:00Z',
    })

    expect(events).toEqual([
      expect.objectContaining({
        subjectId: 1,
        at: '2026-12-07T10:00:00Z',
        reviews: 1,
        readingIncorrect: 1,
        srsBefore: 4,
        srsAfter: 3,
      }),
      expect.objectContaining({ subjectId: 2, reviews: 1, readingIncorrect: 0, srsBefore: 4, srsAfter: 5 }),
    ])
  })
})

describe('missedInLastReview', () => {
  it('returns 0 for a part the item does not have', () => {
    expect(missedInLastReview(0, 0, 0)).toBe(0)
  })

  it('gives the exact count after a single review', () => {
    expect(missedInLastReview(1, 3, 1)).toBe(3)
    expect(missedInLastReview(1, 0, 1)).toBe(0)
  })

  it('reads a broken streak as at least one mistake in later reviews', () => {
    expect(missedInLastReview(6, 2, 1)).toBe(1)
    expect(missedInLastReview(6, 2, 0)).toBe(1)
    expect(missedInLastReview(6, 2, 3)).toBe(0)
  })
})

describe('buildBackfillEvents', () => {
  it('keeps the window before `until` and skips items with no answers', () => {
    const until = '2026-12-07T12:00:00Z'
    const events = buildBackfillEvents({
      stats: [
        makeStat(1, 1, '2026-12-06T10:00:00Z', { ...counts(3, 1, 3, 0), meaning_current_streak: 1, reading_current_streak: 3 }),
        makeStat(2, 2, '2026-11-20T10:00:00Z', counts(1, 0, 1, 0)), // older than 14 days
        makeStat(3, 3, '2026-12-07T13:00:00Z', counts(1, 0, 1, 0)), // after `until`
        makeStat(4, 4, '2026-12-05T10:00:00Z', counts(0, 0, 0, 0)), // no answers
        makeStat(5, 5, '2026-11-24T10:00:00Z', counts(1, 0, 1, 2)), // first review, 2 reading misses
      ],
      until,
      detectedAt: until,
    })
    expect(events).toEqual([
      expect.objectContaining({ subjectId: 1, reviews: 1, meaningIncorrect: 1, readingIncorrect: 0, source: 'backfill' }),
      expect.objectContaining({ subjectId: 5, reviews: 1, meaningIncorrect: 0, readingIncorrect: 2, source: 'backfill' }),
    ])
  })
})

describe('latestUpdatedAt', () => {
  it('picks the newest timestamp, keeping the fallback if nothing is newer', () => {
    expect(
      latestUpdatedAt(
        [{ data_updated_at: '2026-12-01T00:00:00Z' }, { data_updated_at: '2026-12-03T00:00:00Z' }],
        '2026-12-02T00:00:00Z',
      ),
    ).toBe('2026-12-03T00:00:00Z')
    expect(latestUpdatedAt([], '2026-12-02T00:00:00Z')).toBe('2026-12-02T00:00:00Z')
    expect(latestUpdatedAt([{ data_updated_at: null }])).toBeUndefined()
  })
})
