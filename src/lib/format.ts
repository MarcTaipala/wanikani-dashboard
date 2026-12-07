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

/** Show only the last 4 characters of a token. */
export function maskToken(token: string): string {
  return token.length <= 4 ? '••••' : `••••••••${token.slice(-4)}`
}

export function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : pluralForm}`
}
