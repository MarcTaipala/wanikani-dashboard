import { useEffect, useState } from 'react'
import { useMeta } from '../db/hooks'
import { useNow } from '../lib/useNow'
import { useSettings } from '../settings/hooks'
import { effectiveTimeZone, STREAK_MILESTONES } from '../settings/settings'
import { useStreak } from '../stats/hooks'
import { milestoneToCelebrate } from '../stats/streak'
import { useSync } from '../sync/syncContext'
import { dailyMessage, milestoneMessage } from './messages'
import { localTime, showNotification } from './notify'

const STATE_KEY = 'wkd:notified'

interface NotifiedState {
  /** Day key of the last daily notification. */
  daily?: string
  /** Start of the streak the milestones below belong to. */
  streakStart?: string | null
  celebrated?: number[]
}

function readState(): NotifiedState {
  try {
    return JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}') as NotifiedState
  } catch {
    return {}
  }
}

function writeState(state: NotifiedState) {
  try {
    localStorage.setItem(STATE_KEY, JSON.stringify(state))
  } catch {
    // Storage unavailable: worst case a notification repeats.
  }
}

const STALE_MS = 10 * 60_000

/**
 * Fires the daily check-in at the chosen time and celebrates streak
 * milestones, both as system notifications (when enabled) and, for
 * milestones, as a banner in the app.
 */
export function NotificationCenter() {
  const [settings] = useSettings()
  const streak = useStreak()
  const lastSyncAt = useMeta('lastSyncAt')
  const name = useMeta('user')?.username ?? 'Your friend'
  const { status, syncNow } = useSync()
  const [celebration, setCelebration] = useState<{ title: string; body: string } | null>(null)
  // Re-check every minute so the daily time is noticed when it arrives.
  const now = useNow(60_000)
  const timeZone = effectiveTimeZone(settings)
  const { enabled, dailyTime } = settings.notifications

  // Streak milestones.
  useEffect(() => {
    if (!streak) return
    const state = readState()
    const celebrated = state.streakStart === streak.startKey ? (state.celebrated ?? []) : []
    const milestone = milestoneToCelebrate(streak.weeks, STREAK_MILESTONES, celebrated)
    const nextState = {
      ...state,
      streakStart: streak.startKey,
      celebrated: STREAK_MILESTONES.filter((m) => m <= streak.weeks || celebrated.includes(m)),
    }
    if (milestone === null) {
      if (state.streakStart !== streak.startKey) writeState(nextState)
      return
    }
    writeState(nextState)
    const message = milestoneMessage(milestone, settings.streak.daysPerWeek, name)
    // oxlint-disable-next-line react/set-state-in-effect -- reacting to a milestone found in stored data
    setCelebration(message)
    if (enabled) showNotification(message.title, message.body, { big: true, tag: `streak-${milestone}` })
  }, [streak, enabled, settings.streak.daysPerWeek, name])

  // Daily check-in.
  useEffect(() => {
    if (!enabled || !streak) return
    if (localTime(now, timeZone) < dailyTime) return
    if (readState().daily === streak.todayKey) return
    // Make sure today's reviews are counted before judging the day.
    if (!lastSyncAt || now - Date.parse(lastSyncAt) > STALE_MS) {
      if (status !== 'syncing') void syncNow()
      return
    }
    if (status === 'syncing') return
    writeState({ ...readState(), daily: streak.todayKey })
    const message = dailyMessage(streak.studiedToday, streak.todayKey, name)
    showNotification(message.title, message.body, { tag: 'daily' })
  }, [now, enabled, dailyTime, timeZone, streak, lastSyncAt, status, syncNow, name])

  if (!celebration) return null
  return (
    <div className="banner celebration" role="status">
      <div>
        <p className="celebration-title">{celebration.title}</p>
        <p>{celebration.body}</p>
      </div>
      <button type="button" className="button small" onClick={() => setCelebration(null)}>
        Thanks!
      </button>
    </div>
  )
}
