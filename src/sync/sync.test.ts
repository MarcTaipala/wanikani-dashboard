import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WaniKaniClient } from '../api/client'
import { WaniKaniDb } from '../db/db'
import { FakeWaniKani, makeAssignment, makeStat, makeSubject, makeUser } from '../test/fakeApi'
import { syncAll, type SyncOptions } from './sync'

const OLD = '2026-11-01T09:00:00.000000Z' // outside the 14-day backfill window
const T0 = '2026-12-01T09:00:00.000000Z'
const T1 = '2026-12-07T20:15:00.000000Z'
const NOW = new Date('2026-12-07T21:00:00Z')
const opts: SyncOptions = { now: () => NOW }

let db: WaniKaniDb
let api: FakeWaniKani
let client: WaniKaniClient
let dbCount = 0

beforeEach(async () => {
  db = new WaniKaniDb(`test-${++dbCount}`)
  await db.open()
  api = new FakeWaniKani()
  api.perPage = 2
  api.subjects = [
    makeSubject(1, 'kanji', T0, '大'),
    makeSubject(2, 'kanji', T0, '小'),
    makeSubject(3, 'radical', T0, '一'),
    makeSubject(4, 'kanji', OLD, '山'),
  ]
  api.assignments = [
    makeAssignment(11, 1, T0, { srs_stage: 4 }),
    makeAssignment(12, 2, T0, { srs_stage: 2 }),
    makeAssignment(13, 3, T0, { srs_stage: 5, subject_type: 'radical' }),
    makeAssignment(14, 4, OLD, { srs_stage: 6 }),
  ]
  api.reviewStatistics = [
    // Clean history: streaks extend past 1.
    makeStat(21, 1, T0, { meaning_correct: 4, reading_correct: 4, meaning_current_streak: 4, reading_current_streak: 4 }),
    // Last review got the reading wrong: reading streak is back to 1.
    makeStat(22, 2, T0, {
      meaning_correct: 2,
      reading_correct: 2,
      reading_incorrect: 1,
      meaning_current_streak: 2,
      reading_current_streak: 1,
    }),
    makeStat(23, 3, T0, { meaning_correct: 5, meaning_current_streak: 5, subject_type: 'radical' }),
    // Last reviewed long ago: outside the backfill window.
    makeStat(24, 4, OLD, { meaning_correct: 6, reading_correct: 6, meaning_current_streak: 1, reading_current_streak: 6 }),
  ]
  api.levelProgressions = [
    {
      id: 31,
      object: 'level_progression',
      url: 'https://api.wanikani.com/v2/level_progressions/31',
      data_updated_at: T0,
      data: {
        abandoned_at: null,
        completed_at: null,
        created_at: T0,
        level: 1,
        passed_at: null,
        started_at: T0,
        unlocked_at: T0,
      },
    },
  ]
  client = new WaniKaniClient('test-token', { fetch: api.fetch, requestsPerMinute: 1000, sleep: async () => {} })
})

afterEach(async () => {
  db.close()
  await db.delete()
})

const liveEvents = () => db.events.filter((e) => e.source === 'live').sortBy('subjectId')
const backfillEvents = () => db.events.filter((e) => e.source === 'backfill').sortBy('subjectId')

describe('syncAll', () => {
  it('downloads everything on the first sync and reconstructs the last two weeks', async () => {
    const result = await syncAll(client, db, opts)

    expect(result.firstSync).toBe(true)
    expect(result.newEvents).toBe(0)
    expect(result.backfilledEvents).toBe(3)
    expect(await db.subjects.count()).toBe(4)
    expect(await db.assignments.count()).toBe(4)
    expect(await db.reviewStatistics.count()).toBe(4)
    expect(await db.getMeta('baselineAt')).toBe(NOW.toISOString())
    expect(await db.getMeta('backfillDoneAt')).toBeDefined()
    expect(await db.getMeta('cursor:review_statistics')).toBe(T0)
    expect((await db.getMeta('user'))?.username).toBe('learner-user-1')
    expect(api.authHeaders.every((h) => h === 'Bearer test-token')).toBe(true)

    expect(await backfillEvents()).toEqual([
      expect.objectContaining({ subjectId: 1, at: T0, reviews: 1, meaningIncorrect: 0, readingIncorrect: 0 }),
      expect.objectContaining({ subjectId: 2, at: T0, reviews: 1, meaningIncorrect: 0, readingIncorrect: 1 }),
      expect.objectContaining({ subjectId: 3, at: T0, reviews: 1, meaningIncorrect: 0, readingIncorrect: 0 }),
    ])
  })

  it('fetches only changes afterwards and logs reviews and mistakes', async () => {
    await syncAll(client, db, opts)
    api.requests = []

    // The learner reviews 大 (gets the reading wrong twice, drops a stage)
    // and the radical 一 (correct, moves up).
    api.assignments[0] = makeAssignment(11, 1, T1, { srs_stage: 3 })
    api.assignments[2] = makeAssignment(13, 3, T1, { srs_stage: 6, subject_type: 'radical' })
    api.reviewStatistics[0] = makeStat(21, 1, T1, { meaning_correct: 5, reading_correct: 5, reading_incorrect: 2 })
    api.reviewStatistics[2] = makeStat(23, 3, T1, { meaning_correct: 6, subject_type: 'radical' })

    const result = await syncAll(client, db, opts)

    expect(result.firstSync).toBe(false)
    expect(result.backfilledEvents).toBe(0)
    expect(result.changed).toEqual({ subjects: 0, assignments: 2, reviewStatistics: 2, levelProgressions: 0 })

    // Every collection request carries the cursor from the first sync.
    const collectionRequests = api.requests.filter((u) => !/\/(user|summary)$/.test(new URL(u).pathname))
    expect(collectionRequests.length).toBeGreaterThan(0)
    for (const u of collectionRequests) {
      expect(new URL(u).searchParams.get('updated_after')).toBe(T0)
    }

    expect(await liveEvents()).toEqual([
      expect.objectContaining({ subjectId: 1, at: T1, reviews: 1, readingIncorrect: 2, srsBefore: 4, srsAfter: 3 }),
      expect.objectContaining({ subjectId: 3, at: T1, reviews: 1, meaningIncorrect: 0, srsBefore: 5, srsAfter: 6 }),
    ])
    expect(await db.getMeta('cursor:review_statistics')).toBe(T1)
  })

  it('logs nothing when a re-sync finds no changes', async () => {
    await syncAll(client, db, opts)
    const before = await db.events.count()
    const result = await syncAll(client, db, opts)
    expect(result.newEvents).toBe(0)
    expect(result.backfilledEvents).toBe(0)
    expect(result.changed).toEqual({ subjects: 0, assignments: 0, reviewStatistics: 0, levelProgressions: 0 })
    expect(await db.events.count()).toBe(before)
  })

  it('backfills once for an account connected before backfill existed', async () => {
    await syncAll(client, db, opts)
    // A later sync records a review of 大, overwriting its cached pre-baseline stats.
    const afterBaseline = '2026-12-07T22:30:00.000000Z'
    api.reviewStatistics[0] = makeStat(21, 1, afterBaseline, {
      meaning_correct: 5,
      reading_correct: 5,
      meaning_current_streak: 5,
    })
    await syncAll(client, db, { now: () => new Date('2026-12-07T23:00:00Z') })

    // Simulate a database from before this feature: live events, but no backfill.
    await db.events.where('id').anyOf((await backfillEvents()).map((e) => e.id!)).delete()
    await db.meta.delete('backfillDoneAt')

    const result = await syncAll(client, db, { now: () => new Date('2026-12-08T09:00:00Z') })

    // 大's pre-baseline review can no longer be known; the other two still can.
    expect(result.backfilledEvents).toBe(2)
    expect((await backfillEvents()).map((e) => e.subjectId)).toEqual([2, 3])
    expect((await liveEvents()).map((e) => e.subjectId)).toEqual([1])
  })

  it('wipes the cache when the token belongs to a different account', async () => {
    await syncAll(client, db, opts)
    api.user = makeUser('user-2')
    api.reviewStatistics = [makeStat(99, 1, OLD, { meaning_correct: 1, reading_correct: 1 })]

    const result = await syncAll(client, db, opts)

    expect(result.accountChanged).toBe(true)
    expect(result.firstSync).toBe(true)
    expect(result.newEvents).toBe(0)
    expect(await db.reviewStatistics.count()).toBe(1)
    expect(await db.events.count()).toBe(0)
    expect(await db.getMeta('userId')).toBe('user-2')
  })

  it('shares one run between overlapping calls', async () => {
    const [a, b] = await Promise.all([syncAll(client, db, opts), syncAll(client, db, opts)])
    expect(a).toBe(b)
    expect(api.requests.filter((u) => u.endsWith('/user'))).toHaveLength(1)
  })
})
