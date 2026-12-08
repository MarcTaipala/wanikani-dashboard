// Page side of the installable app: service worker registration, the install
// prompt, and the background check-in (Periodic Background Sync).
import { registerSW } from 'virtual:pwa-register'
import { CHECKIN_TAG } from './checkin'

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return
  registerSW({ immediate: true })
}

// ---- Install prompt ----------------------------------------------------------

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const installListeners = new Set<() => void>()
const notifyInstall = () => installListeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    notifyInstall()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    notifyInstall()
  })
}

export const installPrompt = {
  subscribe(listener: () => void) {
    installListeners.add(listener)
    return () => installListeners.delete(listener)
  },
  canInstall: () => deferredPrompt !== null,
  async install(): Promise<boolean> {
    if (!deferredPrompt) return false
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    deferredPrompt = null
    notifyInstall()
    return outcome === 'accepted'
  },
}

export function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
}

// ---- Background check-in --------------------------------------------------------

/** active: registered · needs-install: browser allows it only for the installed app · unsupported */
export type BackgroundStatus = 'active' | 'off' | 'needs-install' | 'unsupported'

interface PeriodicSyncManager {
  register(tag: string, options?: { minInterval: number }): Promise<void>
  unregister(tag: string): Promise<void>
  getTags(): Promise<string[]>
}

async function periodicSync(): Promise<PeriodicSyncManager | null> {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.ready
  return (reg as ServiceWorkerRegistration & { periodicSync?: PeriodicSyncManager }).periodicSync ?? null
}

async function syncPermission(): Promise<PermissionState | 'unsupported'> {
  try {
    const status = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName })
    return status.state
  } catch {
    return 'unsupported'
  }
}

/** Turn the background check-in on or off, and report what actually happened. */
export async function setBackgroundCheckin(enabled: boolean): Promise<BackgroundStatus> {
  const manager = await periodicSync()
  if (!manager) return 'unsupported'
  if (!enabled) {
    await manager.unregister(CHECKIN_TAG).catch(() => undefined)
    return 'off'
  }
  const permission = await syncPermission()
  if (permission === 'unsupported') return 'unsupported'
  if (permission !== 'granted') return 'needs-install'
  try {
    // Ask for hourly; the browser runs it far less often (about daily at best).
    await manager.register(CHECKIN_TAG, { minInterval: 60 * 60 * 1000 })
    return 'active'
  } catch {
    return 'needs-install'
  }
}
