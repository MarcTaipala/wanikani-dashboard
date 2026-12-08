// Notifications shown from the page. With a service worker they go through it,
// which mobile browsers require; otherwise the plain Notification API.
export { localTime } from '../lib/time'

export type Permission = NotificationPermission | 'unsupported'

export function notificationPermission(): Permission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

export async function requestNotificationPermission(): Promise<Permission> {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  return Notification.requestPermission()
}

const ICON = `${import.meta.env.BASE_URL}pwa-192x192.png`

/** Show a system notification. Resolves false if it couldn't be shown. */
export async function showNotification(
  title: string,
  body: string,
  options: { big?: boolean; tag?: string } = {},
): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false
  // Milestones stay on screen until dismissed.
  const opts: NotificationOptions = { body, icon: ICON, tag: options.tag, requireInteraction: options.big ?? false }
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
    if (reg) {
      await reg.showNotification(title, opts)
    } else {
      const n = new Notification(title, opts)
      n.onclick = () => {
        window.focus()
        n.close()
      }
    }
    return true
  } catch {
    return false
  }
}
