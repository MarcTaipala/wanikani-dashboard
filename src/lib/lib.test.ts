import { describe, expect, it } from 'vitest'
import { InvalidTokenError, WaniKaniApiError } from '../api/client'
import { describeError } from './errors'
import { formatRelative, maskToken, plural } from './format'
import { countAvailable, nextReviewSlot } from './summary'

const NOW = Date.parse('2026-12-07T12:30:00Z')

describe('formatRelative', () => {
  it('describes past and future times', () => {
    expect(formatRelative(null, NOW)).toBe('never')
    expect(formatRelative('2026-12-07T12:29:50Z', NOW)).toBe('just now')
    expect(formatRelative('2026-12-07T12:25:00Z', NOW)).toBe('5 minutes ago')
    expect(formatRelative('2026-12-07T14:30:00Z', NOW)).toBe('in 2 hours')
    expect(formatRelative('2026-12-06T12:30:00Z', NOW)).toBe('yesterday')
  })
})

describe('maskToken / plural', () => {
  it('shows only the last 4 characters', () => {
    expect(maskToken('12345678-aaaa-bbbb-cccc-1234567890ab')).toBe('••••••••90ab')
  })

  it('picks the right word form', () => {
    expect(plural(1, 'item')).toBe('1 item')
    expect(plural(1500, 'item')).toBe(`${(1500).toLocaleString()} items`)
  })
})

describe('summary helpers', () => {
  const reviews = [
    { available_at: '2026-12-07T12:00:00Z', subject_ids: [1, 2, 3] },
    { available_at: '2026-12-07T13:00:00Z', subject_ids: [] },
    { available_at: '2026-12-07T14:00:00Z', subject_ids: [4, 5] },
  ]

  it('counts what is available now', () => {
    expect(countAvailable(reviews, NOW)).toBe(3)
    expect(countAvailable(undefined, NOW)).toBe(0)
  })

  it('finds the next non-empty upcoming slot', () => {
    expect(nextReviewSlot(reviews, NOW)).toEqual({ at: '2026-12-07T14:00:00Z', count: 2 })
    expect(nextReviewSlot([], NOW)).toBeNull()
  })
})

describe('describeError', () => {
  it('flags a rejected token', () => {
    expect(describeError(new InvalidTokenError())).toMatchObject({ invalidToken: true })
  })

  it('explains network failures and API errors', () => {
    expect(describeError(new TypeError('Failed to fetch')).message).toMatch(/Couldn't reach WaniKani/)
    expect(describeError(new WaniKaniApiError('Boom', 500)).message).toBe('WaniKani returned an error: Boom')
  })
})
