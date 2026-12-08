import { describe, expect, it } from 'vitest'
import { dailyMessage, milestoneMessage } from '../notifications/messages'
import { localTime } from '../notifications/notify'
import { defaultSettings, parseSettings } from '../settings/settings'
import { addDays } from './activity'
import { computeWeekStreak, milestoneToCelebrate } from './streak'

// 2026-12-07 is a Monday.
const week = (start: string, days: number) => Array.from({ length: days }, (_, i) => addDays(start, i))

describe('computeWeekStreak', () => {
  it('counts consecutive weeks meeting the target, ignoring an unfinished this week', () => {
    const studied = new Set([...week('2026-11-23', 6), ...week('2026-11-30', 7), ...week('2026-12-07', 2)])
    const s = computeWeekStreak(studied, '2026-12-08', 1, 6)
    expect(s).toEqual({ weeks: 2, startKey: '2026-11-23', thisWeekDays: 2, thisWeekMet: false })
  })

  it('adds this week once it reaches the target', () => {
    const studied = new Set([...week('2026-11-30', 6), ...week('2026-12-07', 6)])
    expect(computeWeekStreak(studied, '2026-12-12', 1, 6)).toMatchObject({ weeks: 2, startKey: '2026-11-30' })
  })

  it('breaks on a week below the target and respects the setting', () => {
    const studied = new Set([...week('2026-11-23', 7), ...week('2026-11-30', 5)])
    expect(computeWeekStreak(studied, '2026-12-07', 1, 6).weeks).toBe(0)
    expect(computeWeekStreak(studied, '2026-12-07', 1, 5).weeks).toBe(2)
  })
})

describe('milestoneToCelebrate', () => {
  it('picks the biggest new milestone only', () => {
    expect(milestoneToCelebrate(13, [1, 4, 12, 24], [])).toBe(12)
    expect(milestoneToCelebrate(13, [1, 4, 12, 24], [1, 4, 12])).toBeNull()
    expect(milestoneToCelebrate(4, [1, 4, 12], [1])).toBe(4)
    expect(milestoneToCelebrate(0, [1, 4], [])).toBeNull()
  })
})

describe('messages', () => {
  it('tells the friend whether the learner studied', () => {
    expect(dailyMessage(true, '2026-12-07', 'Aki').title).toBe('Aki studied today')
    expect(dailyMessage(false, '2026-12-07', 'Aki').title).toBe('Aki could use a nudge')
    expect(dailyMessage(true, '2026-12-07', 'Aki').body).toContain('Aki')
    expect(dailyMessage(true, '2026-12-07').body).not.toBe(dailyMessage(true, '2026-12-08').body)
  })

  it('makes milestone messages about the learner', () => {
    expect(milestoneMessage(52, 6, 'Aki').title).toBe('🔥 Aki: 52-week streak!')
    expect(milestoneMessage(1, 6, 'Aki').body).toMatch(/Aki.*6\+ study days/)
  })
})

describe('localTime', () => {
  it('gives 24-hour HH:MM in the time zone', () => {
    const t = Date.parse('2026-12-07T23:05:00Z')
    expect(localTime(t, 'UTC')).toBe('23:05')
    expect(localTime(t, 'Asia/Tokyo')).toBe('08:05')
  })
})

describe('notification settings', () => {
  it('defaults to off, 20:00 and 6 days', () => {
    const d = defaultSettings()
    expect(d.notifications).toEqual({ enabled: false, dailyTime: '20:00' })
    expect(d.streak.daysPerWeek).toBe(6)
  })

  it('validates stored values', () => {
    const s = parseSettings(
      JSON.stringify({ notifications: { enabled: true, dailyTime: '25:99' }, streak: { daysPerWeek: 9 } }),
    )
    expect(s.notifications).toEqual({ enabled: true, dailyTime: '20:00' })
    expect(s.streak.daysPerWeek).toBe(6)
  })
})
