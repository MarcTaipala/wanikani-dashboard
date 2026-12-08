// Browser notifications. A static site has no push server, so these fire from
// the open page (a tab or installed app); with no page open, nothing fires.

export type Permission = NotificationPermission | 'unsupported'

export function notificationPermission(): Permission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

export async function requestNotificationPermission(): Promise<Permission> {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  return Notification.requestPermission()
}

const ICON = `${import.meta.env.BASE_URL}favicon.svg`

/** Show a system notification. Returns false if it couldn't be shown. */
export function showNotification(title: string, body: string, options: { big?: boolean; tag?: string } = {}): boolean {
  if (notificationPermission() !== 'granted') return false
  try {
    const n = new Notification(title, {
      body,
      icon: ICON,
      tag: options.tag,
      // Milestones stay on screen until dismissed.
      requireInteraction: options.big ?? false,
    })
    n.onclick = () => {
      window.focus()
      n.close()
    }
    return true
  } catch {
    // Some mobile browsers only allow notifications from a service worker.
    return false
  }
}

/** "HH:MM" (24-hour) for an instant, in a time zone. */
export function localTime(now: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).formatToParts(new Date(now))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return `${get('hour')}:${get('minute')}`
}
