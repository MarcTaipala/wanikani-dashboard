/// <reference lib="webworker" />
// Service worker: makes the app installable and works offline, and runs the
// daily check-in in the background via Periodic Background Sync (Chrome and
// Edge, installed app only; the browser decides exactly when it runs).
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { getDb } from './db/db'
import { CHECKIN_TAG, runBackgroundCheckin } from './notifications/checkin'

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<{ url: string; revision: string | null }> }

interface PeriodicSyncEvent extends ExtendableEvent {
  readonly tag: string
}

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

self.addEventListener('install', () => void self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('periodicsync', (event) => {
  const e = event as PeriodicSyncEvent
  if (e.tag !== CHECKIN_TAG) return
  e.waitUntil(
    (async () => {
      const result = await runBackgroundCheckin(getDb(), Date.now())
      if (result.status !== 'send') return
      await self.registration.showNotification(result.title, {
        body: result.body,
        icon: `${import.meta.env.BASE_URL}pwa-192x192.png`,
        tag: 'daily',
      })
    })().catch(() => undefined),
  )
})

// Tapping a notification opens (or focuses) the app.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const existing = windows.find((w) => w.url.includes(import.meta.env.BASE_URL))
      if (existing) await existing.focus()
      else await self.clients.openWindow(import.meta.env.BASE_URL)
    })(),
  )
})
