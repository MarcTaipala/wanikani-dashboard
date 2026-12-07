import { describe, expect, it } from 'vitest'
import type { StudyEvent } from '../db/db'
import { addDays, buildTwoWeeks, collectMistakes, dayKey, startOfWeek, twoWeekQueryStart } from './activity'

describe('day keys', () => {
  it('uses the calendar day of the given time zone', () => {
    const instant = '2026-12-07T23:30:00Z'
    expect(dayKey(instant, 'UTC')).toBe('2026-12-07')
    expect(dayKey(instant, 'Asia/Tokyo')).toBe('2026-12-08')
    expect(dayKey(instant, 'America/Los_Angeles')).toBe('2026-12-07')
    // WaniKani's six-digit fractions parse fine.
    expect(dayKey('2026-12-07T23:30:00.000000Z', 'Asia/Tokyo')).toBe('2026-12-08')
  })

  it('does calendar arithmetic across month ends', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-12-01', -7)).toBe('2026-11-24')
  })

  it('finds the start of the week for each setting', () => {
    // 2026-12-09 is a Wednesday.
    expect(startOfWeek('2026-12-09', 1)).toBe('2026-12-07')
    expect(startOfWeek('2026-12-09', 0)).toBe('2026-12-06')
    expect(startOfWeek('2026-12-09', 6)).toBe('2026-12-05')
    expect(startOfWeek('2026-12-07', 1)).toBe('2026-12-07')
  })
})

describe('buildTwoWeeks', () => {
  const now = Date.parse('2026-12-09T15:00:00Z') // Wednesday
  const ev = (at: string, mi = 0, ri = 0) => ({ at, reviews: 1, meaningIncorrect: mi, readingIncorrect: ri })

  it('buckets reviews, mistakes and lessons into last week and this week', () => {
    const result = buildTwoWeeks({
      events: [
        ev('2026-11-30T10:00:00Z'), // Mon of last week
        ev('2026-11-30T11:00:00Z', 1, 0),
        ev('2026-12-06T22:00:00Z', 0, 2), // Sun of last week
        ev('2026-12-08T09:00:00Z'), // Tue this week
        ev('2026-11-29T23:00:00Z'), // before the window
      ],
      lessonTimes: ['2026-12-01T08:00:00Z', '2026-12-09T08:00:00Z', '2026-12-09T08:05:00Z'],
      now,
      timeZone: 'UTC',
      weekStartsOn: 1,
      baselineAt: '2026-12-08T12:00:00Z',
    })

    expect(result.firstKey).toBe('2026-11-30')
    expect(result.lastKey).toBe('2026-12-13')
    expect(result.lastWeek).toMatchObject({ reviews: 3, reviewsWithMistakes: 2, lessons: 1, daysStudied: 3 })
    expect(result.thisWeek).toMatchObject({ reviews: 1, reviewsWithMistakes: 0, lessons: 2, daysStudied: 2 })

    const tue = result.thisWeek.days[1]
    const wed = result.thisWeek.days[2]
    const thu = result.thisWeek.days[3]
    expect(tue).toMatchObject({ key: '2026-12-08', estimated: true, future: false })
    expect(wed).toMatchObject({ key: '2026-12-09', estimated: false, future: false })
    expect(thu).toMatchObject({ estimated: false, future: true })
    expect(result.lastWeek.estimated).toBe(true)
  })

  it('moves an event across midnight when the time zone changes', () => {
    const events = [ev('2026-12-06T23:30:00Z')] // Sunday in UTC, Monday in Tokyo
    const utc = buildTwoWeeks({ events, lessonTimes: [], now, timeZone: 'UTC', weekStartsOn: 1, baselineAt: undefined })
    const tokyo = buildTwoWeeks({
      events,
      lessonTimes: [],
      now,
      timeZone: 'Asia/Tokyo',
      weekStartsOn: 1,
      baselineAt: undefined,
    })
    expect(utc.lastWeek.reviews).toBe(1)
    expect(utc.thisWeek.reviews).toBe(0)
    expect(tokyo.lastWeek.reviews).toBe(0)
    expect(tokyo.thisWeek.days[0].reviews).toBe(1)
  })

  it('queries from early enough to cover the first day in any time zone', () => {
    const start = Date.parse(twoWeekQueryStart(now, 'Pacific/Kiritimati', 1))
    expect(start).toBeLessThanOrEqual(Date.parse('2026-11-29T10:00:00Z'))
  })
})

describe('collectMistakes', () => {
  const event = (subjectId: number, at: string, mi: number, ri: number, source: StudyEvent['source']): StudyEvent => ({
    subjectId,
    subjectType: 'kanji',
    at,
    detectedAt: at,
    reviews: 1,
    meaningIncorrect: mi,
    readingIncorrect: ri,
    srsBefore: null,
    srsAfter: null,
    source,
  })

  it('groups misses per subject, newest first', () => {
    const list = collectMistakes(
      [
        event(1, '2026-12-01T10:00:00Z', 1, 0, 'backfill'),
        event(1, '2026-12-08T10:00:00Z', 0, 2, 'live'),
        event(2, '2026-12-05T10:00:00Z', 0, 1, 'live'),
        event(3, '2026-12-06T10:00:00Z', 0, 0, 'live'), // no mistake
        event(4, '2026-11-01T10:00:00Z', 1, 0, 'live'), // too old
      ],
      Date.parse('2026-11-30T00:00:00Z'),
    )
    expect(list).toEqual([
      expect.objectContaining({
        subjectId: 1,
        reviewsMissed: 2,
        meaning: true,
        reading: true,
        estimated: true,
        lastMissedAt: '2026-12-08T10:00:00Z',
      }),
      expect.objectContaining({ subjectId: 2, reviewsMissed: 1, meaning: false, reading: true, estimated: false }),
    ])
  })
})
