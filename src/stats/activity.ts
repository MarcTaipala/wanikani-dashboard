import type { SubjectType } from '../api/types'
import type { StudyEvent } from '../db/db'
import type { WeekStart } from '../settings/settings'

// Days are identified by "YYYY-MM-DD" keys in the user's time zone. Calendar
// arithmetic on keys is done in UTC, where every day is exactly 24 hours.

const keyFormatters = new Map<string, Intl.DateTimeFormat>()

/** Calendar day of an instant, in the given time zone. */
export function dayKey(time: string | number | Date, timeZone: string): string {
  let fmt = keyFormatters.get(timeZone)
  if (!fmt) {
    // en-CA formats dates as YYYY-MM-DD.
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
    keyFormatters.set(timeZone, fmt)
  }
  return fmt.format(typeof time === 'string' ? new Date(Date.parse(time)) : new Date(time))
}

const keyToUtc = (key: string) => Date.parse(`${key}T00:00:00Z`)
const utcToKey = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function addDays(key: string, days: number): string {
  return utcToKey(keyToUtc(key) + days * 86_400_000)
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(key: string): number {
  return new Date(keyToUtc(key)).getUTCDay()
}

/** First day of the week containing `key`. */
export function startOfWeek(key: string, weekStartsOn: WeekStart): string {
  return addDays(key, -((weekday(key) - weekStartsOn + 7) % 7))
}

export interface DayActivity {
  key: string
  reviews: number
  /** Reviews in which at least one answer was wrong. */
  reviewsWithMistakes: number
  lessons: number
  /** The day falls before tracking started (fully or partly), so reviews are reconstructed. */
  estimated: boolean
  /** The day hasn't happened yet. */
  future: boolean
}

export interface WeekActivity {
  startKey: string
  days: DayActivity[]
  reviews: number
  reviewsWithMistakes: number
  lessons: number
  daysStudied: number
  estimated: boolean
}

export interface TwoWeeks {
  lastWeek: WeekActivity
  thisWeek: WeekActivity
  /** First and last day keys shown. */
  firstKey: string
  lastKey: string
}

/** The earliest instant that can fall inside the two-week window, padded for any time zone. */
export function twoWeekQueryStart(now: number, timeZone: string, weekStartsOn: WeekStart): string {
  const first = addDays(startOfWeek(dayKey(now, timeZone), weekStartsOn), -7)
  return new Date(keyToUtc(first) - 86_400_000).toISOString()
}

const hasMistake = (e: Pick<StudyEvent, 'meaningIncorrect' | 'readingIncorrect'>) =>
  e.meaningIncorrect > 0 || e.readingIncorrect > 0

/**
 * Last week and this week, day by day: reviews (from the event log), reviews
 * with mistakes, and lessons (from assignment start times, which are exact).
 */
export function buildTwoWeeks(input: {
  events: readonly Pick<StudyEvent, 'at' | 'reviews' | 'meaningIncorrect' | 'readingIncorrect'>[]
  lessonTimes: readonly string[]
  now: number
  timeZone: string
  weekStartsOn: WeekStart
  /** When live tracking started; days up to and including this one are reconstructed. */
  baselineAt: string | undefined
}): TwoWeeks {
  const { timeZone } = input
  const todayKey = dayKey(input.now, timeZone)
  const thisWeekStart = startOfWeek(todayKey, input.weekStartsOn)
  const firstKey = addDays(thisWeekStart, -7)
  const baselineKey = input.baselineAt ? dayKey(input.baselineAt, timeZone) : undefined

  const days = new Map<string, DayActivity>()
  for (let i = 0; i < 14; i++) {
    const key = addDays(firstKey, i)
    days.set(key, {
      key,
      reviews: 0,
      reviewsWithMistakes: 0,
      lessons: 0,
      estimated: baselineKey !== undefined && key <= baselineKey,
      future: key > todayKey,
    })
  }

  for (const e of input.events) {
    const day = days.get(dayKey(e.at, timeZone))
    if (!day) continue
    day.reviews += e.reviews
    if (hasMistake(e)) day.reviewsWithMistakes += 1
  }
  for (const t of input.lessonTimes) {
    const day = days.get(dayKey(t, timeZone))
    if (day) day.lessons += 1
  }

  const all = [...days.values()]
  const week = (list: DayActivity[]): WeekActivity => ({
    startKey: list[0].key,
    days: list,
    reviews: sum(list, (d) => d.reviews),
    reviewsWithMistakes: sum(list, (d) => d.reviewsWithMistakes),
    lessons: sum(list, (d) => d.lessons),
    daysStudied: list.filter((d) => d.reviews + d.lessons > 0).length,
    estimated: list.some((d) => d.estimated && !d.future),
  })

  return {
    lastWeek: week(all.slice(0, 7)),
    thisWeek: week(all.slice(7)),
    firstKey,
    lastKey: addDays(firstKey, 13),
  }
}

function sum<T>(list: readonly T[], pick: (item: T) => number): number {
  return list.reduce((total, item) => total + pick(item), 0)
}

export interface MistakeSummary {
  subjectId: number
  subjectType: SubjectType
  /** Reviews of this subject that had at least one wrong answer. */
  reviewsMissed: number
  meaning: boolean
  reading: boolean
  lastMissedAt: string
  /** At least one of the misses was reconstructed rather than measured. */
  estimated: boolean
}

/** Subjects you got wrong since `fromMs`, most recent first. */
export function collectMistakes(events: readonly StudyEvent[], fromMs: number): MistakeSummary[] {
  const bySubject = new Map<number, MistakeSummary>()
  for (const e of events) {
    if (!hasMistake(e) || Date.parse(e.at) < fromMs) continue
    let m = bySubject.get(e.subjectId)
    if (!m) {
      m = {
        subjectId: e.subjectId,
        subjectType: e.subjectType,
        reviewsMissed: 0,
        meaning: false,
        reading: false,
        lastMissedAt: e.at,
        estimated: false,
      }
      bySubject.set(e.subjectId, m)
    }
    m.reviewsMissed += 1
    m.meaning ||= e.meaningIncorrect > 0
    m.reading ||= e.readingIncorrect > 0
    m.estimated ||= e.source === 'backfill'
    if (Date.parse(e.at) > Date.parse(m.lastMissedAt)) m.lastMissedAt = e.at
  }
  return [...bySubject.values()].sort((a, b) => Date.parse(b.lastMissedAt) - Date.parse(a.lastMissedAt))
}

const SRS_NAMES = [
  'Lesson',
  'Apprentice I',
  'Apprentice II',
  'Apprentice III',
  'Apprentice IV',
  'Guru I',
  'Guru II',
  'Master',
  'Enlightened',
  'Burned',
]

export function srsStageName(stage: number | undefined): string {
  return stage === undefined ? '—' : (SRS_NAMES[stage] ?? `Stage ${stage}`)
}
