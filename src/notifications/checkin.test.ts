import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { WaniKaniClient } from '../api/client'
import { WaniKaniDb } from '../db/db'
import { FakeWaniKani, makeAssignment, makeStat } from '../test/fakeApi'
import { runBackgroundCheckin } from './checkin'

const NOW = Date.parse('2026-12-07T21:00:00Z') // 21:00 UTC
let db: WaniKaniDb
let api: FakeWaniKani
let n = 0

const client = () => new WaniKaniClient('t', { fetch: api.fetch, requestsPerMinute: 1000, sleep: async () => {} })
const config = { token: 't', enabled: true, dailyTime: '20:00', timeZone: 'UTC', name: 'Aki' }

beforeEach(async () => {
  db = new WaniKaniDb(`checkin-${++n}`)
  await db.open()
  api = new FakeWaniKani()
  await db.setMeta('workerConfig', config)
})

afterEach(async () => {
  db.close()
  await db.delete()
})

describe('runBackgroundCheckin', () => {
  it('does nothing when off or before the daily time', async () => {
    await db.setMeta('workerConfig', { ...config, enabled: false })
    expect((await runBackgroundCheckin(db, NOW, client)).status).toBe('disabled')
    await db.setMeta('workerConfig', { ...config, dailyTime: '22:00' })
    expect((await runBackgroundCheckin(db, NOW, client)).status).toBe('too-early')
    expect(api.requests).toHaveLength(0)
  })

  it('praises when a review happened today, then never repeats that day', async () => {
    api.reviewStatistics = [makeStat(1, 1, '2026-12-07T18:00:00Z', { meaning_correct: 3 })]
    expect(await runBackgroundCheckin(db, NOW, client)).toMatchObject({
      status: 'send',
      title: 'Aki studied today',
    })
    expect((await runBackgroundCheckin(db, NOW + 60_000, client)).status).toBe('already-sent')
  })

  it('counts a lesson today and nudges when there was nothing', async () => {
    api.reviewStatistics = [makeStat(1, 1, '2026-12-06T23:00:00Z')] // yesterday
    expect(await runBackgroundCheckin(db, NOW, client)).toMatchObject({ title: 'Aki could use a nudge' })

    await db.meta.delete('dailyNotifiedKey')
    api.assignments = [makeAssignment(5, 2, '2026-12-07T10:00:00Z', { started_at: '2026-12-07T10:00:00Z' })]
    expect(await runBackgroundCheckin(db, NOW, client)).toMatchObject({ title: 'Aki studied today' })
  })
})
