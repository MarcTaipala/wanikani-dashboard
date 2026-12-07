import { describe, expect, it } from 'vitest'
import { FakeWaniKani, json, makeSubject } from '../test/fakeApi'
import { API_REVISION, InvalidTokenError, WaniKaniApiError, WaniKaniClient } from './client'

function testClient(fetchImpl: typeof fetch, clock = { t: 1_700_000_000_000 }) {
  return new WaniKaniClient('test-token', {
    fetch: fetchImpl,
    requestsPerMinute: 1000,
    now: () => clock.t,
    sleep: async (ms) => {
      clock.t += ms
    },
  })
}

describe('WaniKaniClient', () => {
  it('sends the token and revision headers', async () => {
    let headers: Headers | undefined
    const client = testClient(async (_url, init) => {
      headers = new Headers(init?.headers)
      return json({ object: 'user', data: {} })
    })
    await client.getUser()
    expect(headers?.get('Authorization')).toBe('Bearer test-token')
    expect(headers?.get('Wanikani-Revision')).toBe(API_REVISION)
  })

  it('follows next_url until the collection is complete', async () => {
    const api = new FakeWaniKani()
    api.perPage = 2
    api.subjects = [1, 2, 3, 4, 5].map((id) => makeSubject(id, 'kanji', '2026-12-01T00:00:00Z'))
    const client = testClient(api.fetch)

    const progress: number[] = []
    const result = await client.getSubjects(undefined, (p) => progress.push(p.fetched))

    expect(result.data.map((s) => s.id)).toEqual([1, 2, 3, 4, 5])
    expect(result.totalCount).toBe(5)
    expect(api.requests).toHaveLength(3)
    expect(progress).toEqual([2, 4, 5])
  })

  it('joins array filters with commas and skips empty ones', async () => {
    const api = new FakeWaniKani()
    const client = testClient(api.fetch)
    await client.getAssignments({ subject_ids: [8, 16, 64], updated_after: undefined })
    const url = new URL(api.requests[0])
    expect(url.searchParams.get('subject_ids')).toBe('8,16,64')
    expect(url.searchParams.has('updated_after')).toBe(false)
  })

  it('waits for RateLimit-Reset after a 429 and then retries', async () => {
    const clock = { t: 1_700_000_000_000 }
    let calls = 0
    const client = testClient(async () => {
      calls++
      if (calls === 1) {
        return json({ error: 'Rate Limit Exceeded', code: 429 }, 429, {
          'RateLimit-Reset': String(Math.floor(clock.t / 1000) + 10),
        })
      }
      return json({ object: 'report', data: { lessons: [], reviews: [], next_reviews_at: null } })
    }, clock)

    const start = clock.t
    await client.getSummary()
    expect(calls).toBe(2)
    expect(clock.t - start).toBeGreaterThanOrEqual(10_000)
  })

  it('retries server errors with back-off', async () => {
    let calls = 0
    const client = testClient(async () => {
      calls++
      return calls < 3 ? json({ error: 'Unavailable', code: 503 }, 503) : json({ object: 'user', data: {} })
    })
    await client.getUser()
    expect(calls).toBe(3)
  })

  it('throws InvalidTokenError on 401 without retrying', async () => {
    let calls = 0
    const client = testClient(async () => {
      calls++
      return json({ error: 'Unauthorized. Nice try.', code: 401 }, 401)
    })
    await expect(client.getUser()).rejects.toBeInstanceOf(InvalidTokenError)
    expect(calls).toBe(1)
  })

  it('surfaces the API error message for other failures', async () => {
    const client = testClient(async () => json({ error: 'Not found', code: 404 }, 404))
    const error = await client.request('/nope').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(WaniKaniApiError)
    expect((error as WaniKaniApiError).message).toBe('Not found')
    expect((error as WaniKaniApiError).status).toBe(404)
  })

  it('refuses to send the token to another host, even from a next_url', async () => {
    const client = testClient(async () =>
      json({
        object: 'collection',
        pages: { next_url: 'https://evil.example/v2/subjects?page_after_id=1', previous_url: null, per_page: 1 },
        total_count: 2,
        data_updated_at: null,
        data: [{ id: 1 }],
      }),
    )
    await expect(client.getSubjects()).rejects.toThrow(/Refusing to send the API token/)
  })
})
