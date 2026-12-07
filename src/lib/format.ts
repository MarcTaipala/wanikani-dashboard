const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** "just now", "5 minutes ago", "in 2 hours", "yesterday"… */
export function formatRelative(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return 'never'
  const diffSeconds = (Date.parse(iso) - now) / 1000
  const abs = Math.abs(diffSeconds)
  if (abs < 45) return diffSeconds <= 0 ? 'just now' : 'in a moment'
  if (abs < 60 * 60) return relative.format(Math.round(diffSeconds / 60), 'minute')
  if (abs < 60 * 60 * 24) return relative.format(Math.round(diffSeconds / 3600), 'hour')
  return relative.format(Math.round(diffSeconds / 86_400), 'day')
}

/**
 * Like formatRelative, for something known to be in the past (e.g. the last
 * sync). A clock that ticks every 30 s can lag behind it, which would
 * otherwise read as "in a moment".
 */
export function formatSince(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return 'never'
  return formatRelative(iso, Math.max(now, Date.parse(iso)))
}

/** e.g. "Mon 21:00" in the given time zone. */
export function formatDayTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(new Date(iso))
}

/** e.g. "7 Dec 2026" in the given time zone. */
export function formatDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone }).format(new Date(iso))
}

// Day keys ("YYYY-MM-DD") are already calendar dates, so format them in UTC.
const keyDate = (key: string) => new Date(`${key}T00:00:00Z`)
const narrowWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'narrow', timeZone: 'UTC' })
const longDay = new Intl.DateTimeFormat(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' })

/** "M", "T", … for a day key. */
export function formatWeekdayNarrow(key: string): string {
  return narrowWeekday.format(keyDate(key))
}

/** "Mon, Dec 7" for a day key. */
export function formatDayKey(key: string): string {
  return longDay.format(keyDate(key))
}

/** Show only the last 4 characters of a token. */
export function maskToken(token: string): string {
  return token.length <= 4 ? '••••' : `••••••••${token.slice(-4)}`
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : pluralForm}`
}
