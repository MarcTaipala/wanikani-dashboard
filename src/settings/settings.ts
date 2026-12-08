// User settings, kept in localStorage. Parsing is defensive: anything missing,
// malformed or out of range falls back to its default, so a bad value can
// never break the app.

export type ThemePreference = 'system' | 'light' | 'dark'
/** 0 = Sunday, 1 = Monday, 6 = Saturday. */
export type WeekStart = 0 | 1 | 6

export interface ReminderSettings {
  enabled: boolean
  /** Local times "HH:MM" at which to check, e.g. ["20:00", "22:00"]. */
  times: string[]
  /** Days of the week to remind on, 0 = Sunday. */
  days: number[]
  /** Only remind when at least this many reviews are waiting. */
  minPendingReviews: number
  pauseOnVacation: boolean
}

export interface Settings {
  theme: ThemePreference
  weekStartsOn: WeekStart
  /** IANA time zone, or '' to follow the device. */
  timeZone: string
  /** Minutes between automatic syncs while the app is open; 0 = manual only. */
  syncIntervalMinutes: number
  goals: {
    dailyReviews: number
    weeklyLessons: number
  }
  /** Used from Phase 6 (notifications). */
  reminders: ReminderSettings
  notifications: {
    enabled: boolean
    /** Local "HH:MM" for the daily check-in notification. */
    dailyTime: string
  }
  streak: {
    /** Days of study a week needs to keep the weekly streak alive (1–7). */
    daysPerWeek: number
  }
}

export const STREAK_MILESTONES = [1, 4, 12, 24, 48, 52] as const

export const SETTINGS_KEY = 'wkd:settings'
export const TOKEN_KEY = 'wkd:token'
export const SYNC_INTERVAL_OPTIONS = [0, 5, 15, 30, 60] as const

export function defaultSettings(): Settings {
  return {
    theme: 'system',
    weekStartsOn: 1,
    timeZone: '',
    syncIntervalMinutes: 15,
    goals: { dailyReviews: 100, weeklyLessons: 30 },
    reminders: {
      enabled: false,
      times: ['20:00'],
      days: [0, 1, 2, 3, 4, 5, 6],
      minPendingReviews: 1,
      pauseOnVacation: true,
    },
    notifications: { enabled: false, dailyTime: '20:00' },
    streak: { daysPerWeek: 6 },
  }
}

type Json = Record<string, unknown>

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)

function oneOf<T>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

function intIn(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

export function isValidTimeZone(zone: string): boolean {
  if (zone === '') return true
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return true
  } catch {
    return false
  }
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

function parseReminders(value: unknown, fallback: ReminderSettings): ReminderSettings {
  if (!isObject(value)) return fallback
  const times = Array.isArray(value.times)
    ? [...new Set(value.times.filter((t): t is string => typeof t === 'string' && TIME_RE.test(t)))].sort()
    : fallback.times
  const days = Array.isArray(value.days)
    ? [...new Set(value.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
    : fallback.days
  return {
    enabled: bool(value.enabled, fallback.enabled),
    times,
    days,
    minPendingReviews: intIn(value.minPendingReviews, 1, 10_000, fallback.minPendingReviews),
    pauseOnVacation: bool(value.pauseOnVacation, fallback.pauseOnVacation),
  }
}

/** Parse stored settings, falling back to defaults field by field. */
export function parseSettings(raw: string | null): Settings {
  const d = defaultSettings()
  if (!raw) return d
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return d
  }
  if (!isObject(value)) return d

  const goals = isObject(value.goals) ? value.goals : {}
  const notifications = isObject(value.notifications) ? value.notifications : {}
  const streak = isObject(value.streak) ? value.streak : {}
  const timeZone = typeof value.timeZone === 'string' && isValidTimeZone(value.timeZone) ? value.timeZone : d.timeZone

  return {
    theme: oneOf(value.theme, ['system', 'light', 'dark'] as const, d.theme),
    weekStartsOn: oneOf(value.weekStartsOn, [0, 1, 6] as const, d.weekStartsOn),
    timeZone,
    syncIntervalMinutes: oneOf(value.syncIntervalMinutes, SYNC_INTERVAL_OPTIONS, d.syncIntervalMinutes as 15),
    goals: {
      dailyReviews: intIn(goals.dailyReviews, 0, 10_000, d.goals.dailyReviews),
      weeklyLessons: intIn(goals.weeklyLessons, 0, 10_000, d.goals.weeklyLessons),
    },
    reminders: parseReminders(value.reminders, d.reminders),
    notifications: {
      enabled: bool(notifications.enabled, d.notifications.enabled),
      dailyTime:
        typeof notifications.dailyTime === 'string' && TIME_RE.test(notifications.dailyTime)
          ? notifications.dailyTime
          : d.notifications.dailyTime,
    },
    streak: { daysPerWeek: intIn(streak.daysPerWeek, 1, 7, d.streak.daysPerWeek) },
  }
}

export function parseToken(raw: string | null): string | null {
  const token = raw?.trim()
  return token ? token : null
}

/** The time zone to use for dates: the chosen one, or the device's. */
export function effectiveTimeZone(settings: Pick<Settings, 'timeZone'>): string {
  return settings.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone
}
