import { describe, expect, it } from 'vitest'
import { defaultSettings, parseSettings, parseToken } from './settings'
import { createLocalStore } from './store'

describe('parseSettings', () => {
  it('returns defaults for missing or broken data', () => {
    expect(parseSettings(null)).toEqual(defaultSettings())
    expect(parseSettings('not json')).toEqual(defaultSettings())
    expect(parseSettings('[1,2,3]')).toEqual(defaultSettings())
  })

  it('keeps valid values', () => {
    const stored = {
      theme: 'dark',
      weekStartsOn: 0,
      timeZone: 'Asia/Tokyo',
      syncIntervalMinutes: 30,
      goals: { dailyReviews: 150, weeklyLessons: 50 },
      reminders: { enabled: true, times: ['22:00', '20:30'], days: [1, 2], minPendingReviews: 10, pauseOnVacation: false },
    }
    expect(parseSettings(JSON.stringify(stored))).toEqual({
      ...stored,
      notifications: defaultSettings().notifications,
      streak: defaultSettings().streak,
      reminders: { ...stored.reminders, times: ['20:30', '22:00'] },
    })
  })

  it('replaces each invalid field with its default, keeping the rest', () => {
    const d = defaultSettings()
    const parsed = parseSettings(
      JSON.stringify({
        theme: 'neon',
        weekStartsOn: 3,
        timeZone: 'Mars/Olympus_Mons',
        syncIntervalMinutes: 7,
        goals: { dailyReviews: -5, weeklyLessons: 40 },
        reminders: { enabled: 'yes', times: ['25:00', '07:15', 'noon'], days: [9, 2, 2], minPendingReviews: 0 },
      }),
    )
    expect(parsed.theme).toBe(d.theme)
    expect(parsed.weekStartsOn).toBe(d.weekStartsOn)
    expect(parsed.timeZone).toBe('')
    expect(parsed.syncIntervalMinutes).toBe(d.syncIntervalMinutes)
    expect(parsed.goals).toEqual({ dailyReviews: d.goals.dailyReviews, weeklyLessons: 40 })
    expect(parsed.reminders).toEqual({
      enabled: d.reminders.enabled,
      times: ['07:15'],
      days: [2],
      minPendingReviews: d.reminders.minPendingReviews,
      pauseOnVacation: d.reminders.pauseOnVacation,
    })
  })
})

describe('parseToken', () => {
  it('trims and treats blank as no token', () => {
    expect(parseToken('  abc  ')).toBe('abc')
    expect(parseToken('   ')).toBeNull()
    expect(parseToken(null)).toBeNull()
  })
})

class MemoryStorage {
  data = new Map<string, string>()
  getItem(key: string) {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.data.set(key, value)
  }
  removeItem(key: string) {
    this.data.delete(key)
  }
}

function fakeWindow() {
  const target = new EventTarget()
  return {
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    /** Simulate another tab changing storage. */
    fireStorage(key: string | null) {
      const event = new Event('storage') as Event & { key: string | null }
      event.key = key
      target.dispatchEvent(event)
    },
  }
}

describe('createLocalStore', () => {
  function makeStore(storage = new MemoryStorage(), events = fakeWindow()) {
    const store = createLocalStore({
      key: 'k',
      parse: parseToken,
      serialize: (v) => v,
      storage: storage as unknown as Storage,
      events: events as unknown as Window,
    })
    return { store, storage, events }
  }

  it('persists values and notifies subscribers', () => {
    const { store, storage } = makeStore()
    let calls = 0
    store.subscribe(() => calls++)

    store.set('token-1')
    expect(store.get()).toBe('token-1')
    expect(storage.getItem('k')).toBe('token-1')
    expect(calls).toBe(1)

    store.set(null)
    expect(storage.getItem('k')).toBeNull()
    expect(calls).toBe(2)
  })

  it('picks up changes made in another tab', () => {
    const { store, storage, events } = makeStore()
    let calls = 0
    store.subscribe(() => calls++)

    storage.setItem('k', 'from-other-tab')
    events.fireStorage('other-key')
    expect(calls).toBe(0)

    events.fireStorage('k')
    expect(store.get()).toBe('from-other-tab')
    expect(calls).toBe(1)
  })

  it('keeps working in memory when storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => undefined,
    }
    const { store } = makeStore(broken as unknown as MemoryStorage)
    expect(store.get()).toBeNull()
    store.set('still-works')
    expect(store.get()).toBe('still-works')
  })
})
