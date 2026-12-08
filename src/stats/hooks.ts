import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import type { Assignment, Subject } from '../api/types'
import { getDb } from '../db/db'
import { useMeta } from '../db/hooks'
import { useNow } from '../lib/useNow'
import { useSettings } from '../settings/hooks'
import { effectiveTimeZone } from '../settings/settings'
import { buildTwoWeeks, collectMistakes, dayKey, twoWeekQueryStart, type MistakeSummary, type TwoWeeks } from './activity'
import { computeWeekStreak, type WeekStreak } from './streak'

export interface TwoWeekData {
  twoWeeks: TwoWeeks
  mistakes: MistakeSummary[]
  timeZone: string
}

/** Last week and this week of activity, plus the mistakes made in them. Undefined while loading. */
export function useTwoWeekData(): TwoWeekData | undefined {
  const [settings] = useSettings()
  const timeZone = effectiveTimeZone(settings)
  const now = useNow(60_000)
  const baselineAt = useMeta('baselineAt')
  const queryStart = twoWeekQueryStart(now, timeZone, settings.weekStartsOn)

  const raw = useLiveQuery(async () => {
    const db = getDb()
    const [events, lessons] = await Promise.all([
      db.events.where('at').aboveOrEqual(queryStart).toArray(),
      db.assignments.where('data.started_at').aboveOrEqual(queryStart).toArray(),
    ])
    return { events, lessonTimes: lessons.map((a) => a.data.started_at).filter((t): t is string => !!t) }
  }, [queryStart])

  return useMemo(() => {
    if (!raw) return undefined
    const twoWeeks = buildTwoWeeks({
      events: raw.events,
      lessonTimes: raw.lessonTimes,
      now,
      timeZone,
      weekStartsOn: settings.weekStartsOn,
      baselineAt,
    })
    const inWindow = raw.events.filter((e) => {
      const key = dayKey(e.at, timeZone)
      return key >= twoWeeks.firstKey && key <= twoWeeks.lastKey
    })
    return { twoWeeks, mistakes: collectMistakes(inWindow, 0), timeZone }
  }, [raw, now, timeZone, settings.weekStartsOn, baselineAt])
}

/** The weekly streak, from every day with a logged review or a lesson. */
export function useStreak(): (WeekStreak & { todayKey: string; studiedToday: boolean }) | undefined {
  const [settings] = useSettings()
  const timeZone = effectiveTimeZone(settings)
  const now = useNow(60_000)
  const todayKey = dayKey(now, timeZone)

  const studied = useLiveQuery(async () => {
    const db = getDb()
    const days = new Set<string>()
    await db.events.each((e) => {
      days.add(dayKey(e.at, timeZone))
    })
    await db.assignments.where('data.started_at').above('').each((a) => {
      if (a.data.started_at) days.add(dayKey(a.data.started_at, timeZone))
    })
    return days
  }, [timeZone])

  return useMemo(() => {
    if (!studied) return undefined
    const streak = computeWeekStreak(studied, todayKey, settings.weekStartsOn, settings.streak.daysPerWeek)
    return { ...streak, todayKey, studiedToday: studied.has(todayKey) }
  }, [studied, todayKey, settings.weekStartsOn, settings.streak.daysPerWeek])
}

/** Subjects and current assignments for a list of subject ids. */
export function useSubjectDetails(subjectIds: readonly number[]) {
  const key = subjectIds.join(',')
  return useLiveQuery(async () => {
    const db = getDb()
    const [subjects, assignments] = await Promise.all([
      db.subjects.bulkGet([...subjectIds]),
      db.assignments.where('data.subject_id').anyOf([...subjectIds]).toArray(),
    ])
    const subjectById = new Map<number, Subject>()
    for (const s of subjects) if (s) subjectById.set(s.id, s)
    const assignmentBySubject = new Map<number, Assignment>()
    for (const a of assignments) assignmentBySubject.set(a.data.subject_id, a)
    return { subjectById, assignmentBySubject }
  }, [key]) // `key` stands in for the ids array, whose identity changes every render
}
