import type { WeekStart } from '../settings/settings'
import { addDays, startOfWeek } from './activity'

export interface WeekStreak {
  /** Consecutive qualifying weeks, counting this week once it qualifies. */
  weeks: number
  /** First day of the oldest week in the streak, identifying this streak. */
  startKey: string | null
  /** Days studied so far this week. */
  thisWeekDays: number
  thisWeekMet: boolean
}

/**
 * A week counts when you studied on at least `daysPerWeek` of its days.
 * This week can't break the streak while it's still going: it only adds to
 * the count once it reaches the target.
 */
export function computeWeekStreak(
  studiedDays: ReadonlySet<string>,
  todayKey: string,
  weekStartsOn: WeekStart,
  daysPerWeek: number,
): WeekStreak {
  const countDays = (weekStart: string) => {
    let n = 0
    for (let i = 0; i < 7; i++) if (studiedDays.has(addDays(weekStart, i))) n++
    return n
  }

  const thisWeek = startOfWeek(todayKey, weekStartsOn)
  const thisWeekDays = countDays(thisWeek)
  const thisWeekMet = thisWeekDays >= daysPerWeek

  let weeks = thisWeekMet ? 1 : 0
  let startKey: string | null = thisWeekMet ? thisWeek : null
  // Walk back week by week; cap at about 10 years.
  for (let w = 1; w < 520; w++) {
    const start = addDays(thisWeek, -7 * w)
    if (countDays(start) < daysPerWeek) break
    weeks++
    startKey = start
  }
  return { weeks, startKey, thisWeekDays, thisWeekMet }
}

/** The biggest milestone reached that hasn't been celebrated yet, if any. */
export function milestoneToCelebrate(
  weeks: number,
  milestones: readonly number[],
  celebrated: readonly number[],
): number | null {
  const due = milestones.filter((m) => m <= weeks && !celebrated.includes(m))
  return due.length ? Math.max(...due) : null
}
