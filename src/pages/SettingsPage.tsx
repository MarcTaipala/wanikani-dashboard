import { useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { TokenForm } from '../components/TokenForm'
import { getDb } from '../db/db'
import { useMeta } from '../db/hooks'
import { formatSince, maskToken, plural } from '../lib/format'
import { useNow } from '../lib/useNow'
import { useSettings, useToken } from '../settings/hooks'
import {
  SYNC_INTERVAL_OPTIONS,
  type Settings,
  type ThemePreference,
  type WeekStart,
} from '../settings/settings'
import {
  notificationPermission,
  requestNotificationPermission,
  showNotification,
  type Permission,
} from '../notifications/notify'
import { installPrompt, isInstalled, setBackgroundCheckin, type BackgroundStatus } from '../notifications/pwa'
import { waitForSync } from '../sync/sync'
import { useSync } from '../sync/syncContext'

export function SettingsPage() {
  return (
    <>
      <section className="page-heading">
        <h1>Settings</h1>
        <p className="muted">Saved in this browser as soon as you change them.</p>
      </section>
      <AccountSection />
      <SyncSection />
      <NotificationsSection />
      <DisplaySection />
      <GoalsSection />
      <DataSection />
    </>
  )
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="card settings-section">
      <h2>{title}</h2>
      {description && <p className="muted">{description}</p>}
      {children}
    </section>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}

// ---- Account ----------------------------------------------------------------

function AccountSection() {
  const [token, setToken] = useToken()
  const user = useMeta('user')
  const [replacing, setReplacing] = useState(false)

  async function disconnect() {
    const ok = window.confirm(
      'Disconnect and delete all WaniKani data stored in this browser, including the review history this app has ' +
        'built up? Your settings are kept. This cannot be undone.',
    )
    if (!ok) return
    setToken(null)
    const db = getDb()
    await waitForSync(db)
    await db.clearAll()
  }

  return (
    <Section title="Account">
      <dl className="details">
        <dt>WaniKani user</dt>
        <dd>{user ? `${user.username} (level ${user.level})` : '—'}</dd>
        <dt>API token</dt>
        <dd className="mono">{token ? maskToken(token) : '—'}</dd>
      </dl>

      {replacing ? (
        <TokenForm
          submitLabel="Save new token"
          onCancel={() => setReplacing(false)}
          onConnected={(newToken) => {
            setToken(newToken)
            setReplacing(false)
          }}
        />
      ) : (
        <div className="form-actions">
          <button type="button" className="button" onClick={() => setReplacing(true)}>
            Replace token
          </button>
          <button type="button" className="button danger" onClick={() => void disconnect()}>
            Disconnect
          </button>
        </div>
      )}
      {replacing && (
        <p className="field-hint">
          If the new token belongs to a different WaniKani account, this browser's data is replaced with that
          account's.
        </p>
      )}
    </Section>
  )
}

// ---- Sync -------------------------------------------------------------------

function intervalLabel(minutes: number): string {
  if (minutes === 0) return 'Only when I click "Sync now"'
  if (minutes === 60) return 'Every hour'
  return `Every ${minutes} minutes`
}

function SyncSection() {
  const [settings, update] = useSettings()
  const { status, lastResult, syncNow } = useSync()
  const lastSyncAt = useMeta('lastSyncAt')
  const now = useNow()

  return (
    <Section title="Sync" description="The app downloads changes from WaniKani while it's open.">
      <Field label="Sync automatically" hint="Also syncs when you come back to the tab and the data is out of date.">
        {(id) => (
          <select
            id={id}
            value={settings.syncIntervalMinutes}
            onChange={(e) => update({ syncIntervalMinutes: Number(e.target.value) })}
          >
            {SYNC_INTERVAL_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {intervalLabel(m)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <p>
        Last synced <strong>{formatSince(lastSyncAt, now)}</strong>
        {lastResult && !lastResult.firstSync && (
          <span className="muted">
            {' '}
            ({plural(lastResult.changed.assignments + lastResult.changed.reviewStatistics, 'change')},{' '}
            {plural(lastResult.newEvents, 'new review')})
          </span>
        )}
      </p>
      <button type="button" className="button" onClick={() => void syncNow()} disabled={status === 'syncing'}>
        {status === 'syncing' ? 'Syncing…' : 'Sync now'}
      </button>
    </Section>
  )
}

// ---- Notifications ----------------------------------------------------------

const PERMISSION_TEXT: Record<Permission, string> = {
  granted: '',
  default: '',
  denied:
    'Notifications are blocked for this site. Allow them in your browser\'s site settings, then turn this on again.',
  unsupported: "This browser doesn't support notifications.",
}

function NotificationsSection() {
  const [settings, update] = useSettings()
  const { notifications, streak } = settings
  const [permission, setPermission] = useState<Permission>(notificationPermission)

  async function toggle(on: boolean) {
    if (!on) {
      update({ notifications: { ...notifications, enabled: false } })
      return
    }
    const result = await requestNotificationPermission()
    setPermission(result)
    update({ notifications: { ...notifications, enabled: result === 'granted' } })
  }

  return (
    <Section
      title="Notifications"
      description="A daily check-in (a well-done or a nudge) and a bigger message at 1, 4, 12, 24, 48 and 52-week streaks."
    >
      <label className="checkbox-row">
        <input
          type="checkbox"
          checked={notifications.enabled && permission === 'granted'}
          disabled={permission === 'unsupported'}
          onChange={(e) => void toggle(e.target.checked)}
        />
        <span>Send notifications</span>
      </label>
      {PERMISSION_TEXT[permission] && <p className="form-error">{PERMISSION_TEXT[permission]}</p>}

      <Field label="Daily check-in time" hint="Says well done if you've studied today, or gives a nudge if not.">
        {(id) => (
          <input
            id={id}
            type="time"
            value={notifications.dailyTime}
            onChange={(e) => e.target.value && update({ notifications: { ...notifications, dailyTime: e.target.value } })}
          />
        )}
      </Field>

      <Field label="Study days per week to keep a streak" hint="A day counts if you did any reviews or lessons.">
        {(id) => (
          <select
            id={id}
            value={streak.daysPerWeek}
            onChange={(e) => update({ streak: { daysPerWeek: Number(e.target.value) } })}
          >
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'day' : 'days'}
              </option>
            ))}
          </select>
        )}
      </Field>

      <button
        type="button"
        className="button"
        disabled={permission !== 'granted'}
        onClick={() => void showNotification('Test notification', 'Notifications are working. 頑張って!')}
      >
        Send a test notification
      </button>

      <BackgroundCheckinStatus enabled={notifications.enabled && permission === 'granted'} />
    </Section>
  )
}

const BACKGROUND_TEXT: Record<BackgroundStatus, string> = {
  active:
    'Background check-in is on: the installed app can notify you even when it\'s closed. Your browser decides exactly when it runs (about once a day at most), so it may come later than the time above.',
  off: '',
  'needs-install':
    'To get check-ins while the site is closed, install it as an app. Chrome and Edge only allow background checks for installed apps.',
  unsupported:
    "This browser can't check in the background, so check-ins only appear while the site is open. Chrome or Edge on Android or desktop can.",
}

function BackgroundCheckinStatus({ enabled }: { enabled: boolean }) {
  const [status, setStatus] = useState<BackgroundStatus | null>(null)
  const canInstall = useSyncExternalStore(installPrompt.subscribe, installPrompt.canInstall)

  useEffect(() => {
    let cancelled = false
    void setBackgroundCheckin(enabled).then((s) => !cancelled && setStatus(s))
    return () => {
      cancelled = true
    }
  }, [enabled, canInstall])

  async function install() {
    await installPrompt.install()
    setStatus(await setBackgroundCheckin(enabled))
  }

  if (!enabled || !status || status === 'off') return null
  return (
    <div className="background-status" data-status={status}>
      <p className="field-hint">{BACKGROUND_TEXT[status]}</p>
      {status === 'needs-install' && !isInstalled() && (
        <button type="button" className="button primary" onClick={() => void install()} disabled={!canInstall}>
          Install app
        </button>
      )}
      {status === 'needs-install' && !canInstall && !isInstalled() && (
        <p className="field-hint">
          If the button is greyed out, use your browser's menu: "Install app" or "Add to Home screen".
        </p>
      )}
    </div>
  )
}

// ---- Display ----------------------------------------------------------------

const THEMES: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Match device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

const WEEK_STARTS: { value: WeekStart; label: string }[] = [
  { value: 1, label: 'Monday' },
  { value: 0, label: 'Sunday' },
  { value: 6, label: 'Saturday' },
]

function DisplaySection() {
  const [settings, update] = useSettings()
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const zones = useMemo(() => Intl.supportedValuesOf('timeZone'), [])

  return (
    <Section title="Display">
      <fieldset className="field">
        <legend>Theme</legend>
        <div className="segmented">
          {THEMES.map((t) => (
            <label key={t.value}>
              <input
                type="radio"
                name="theme"
                value={t.value}
                checked={settings.theme === t.value}
                onChange={() => update({ theme: t.value })}
              />
              <span>{t.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field label="Week starts on">
        {(id) => (
          <select
            id={id}
            value={settings.weekStartsOn}
            onChange={(e) => update({ weekStartsOn: Number(e.target.value) as WeekStart })}
          >
            {WEEK_STARTS.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
        )}
      </Field>

      <Field label="Time zone" hint="Decides where one day ends and the next begins in your stats.">
        {(id) => (
          <select id={id} value={settings.timeZone} onChange={(e) => update({ timeZone: e.target.value })}>
            <option value="">Device time zone ({deviceZone})</option>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        )}
      </Field>
    </Section>
  )
}

// ---- Goals ------------------------------------------------------------------

function GoalsSection() {
  const [settings, update] = useSettings()
  const setGoal = (key: keyof Settings['goals'], raw: string) => {
    const value = Math.max(0, Math.min(10_000, Math.round(Number(raw) || 0)))
    update({ goals: { ...settings.goals, [key]: value } })
  }

  return (
    <Section title="Goals" description="Targets shown on the dashboard. Set to 0 to hide a goal.">
      <div className="field-row">
        <Field label="Reviews per day">
          {(id) => (
            <input
              id={id}
              type="number"
              min={0}
              max={10_000}
              inputMode="numeric"
              value={settings.goals.dailyReviews}
              onChange={(e) => setGoal('dailyReviews', e.target.value)}
            />
          )}
        </Field>
        <Field label="Lessons per week">
          {(id) => (
            <input
              id={id}
              type="number"
              min={0}
              max={10_000}
              inputMode="numeric"
              value={settings.goals.weeklyLessons}
              onChange={(e) => setGoal('weeklyLessons', e.target.value)}
            />
          )}
        </Field>
      </div>
    </Section>
  )
}

// ---- Data -------------------------------------------------------------------

function DataSection() {
  const { syncNow } = useSync()
  const baselineAt = useMeta('baselineAt')
  const [busy, setBusy] = useState(false)

  async function redownload() {
    const ok = window.confirm(
      'Delete the WaniKani data stored in this browser and download it again? The review history this app has ' +
        'built up (your logged reviews and mistakes) will be lost. Your token and settings are kept.',
    )
    if (!ok) return
    setBusy(true)
    try {
      const db = getDb()
      await waitForSync(db)
      await db.clearAll()
      await syncNow()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Section title="Data" description="Everything lives in this browser's storage.">
      <p>
        Review history tracked since{' '}
        <strong>{baselineAt ? new Date(baselineAt).toLocaleString() : 'the first sync finishes'}</strong>.
      </p>
      <button type="button" className="button danger" onClick={() => void redownload()} disabled={busy}>
        {busy ? 'Re-downloading…' : 'Delete local data and re-download'}
      </button>
    </Section>
  )
}
