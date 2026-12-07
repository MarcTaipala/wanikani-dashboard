import { describe, expect, it } from 'vitest'
import { RateLimiter } from './rateLimiter'

function fakeClock() {
  const clock = { t: 0, slept: [] as number[] }
  return {
    clock,
    now: () => clock.t,
    sleep: async (ms: number) => {
      clock.slept.push(ms)
      clock.t += ms
    },
  }
}

describe('RateLimiter', () => {
  it('lets requests through until the window is full, then waits for the oldest to expire', async () => {
    const { clock, now, sleep } = fakeClock()
    const limiter = new RateLimiter(3, 1000, now, sleep)

    await limiter.acquire()
    clock.t = 100
    await limiter.acquire()
    clock.t = 200
    await limiter.acquire()
    expect(clock.slept).toEqual([])

    clock.t = 300
    await limiter.acquire()
    // The first request was at t=0, so the 4th must wait until t=1000.
    expect(clock.slept).toEqual([700])
    expect(clock.t).toBe(1000)
  })

  it('serves concurrent callers in order', async () => {
    const { now, sleep } = fakeClock()
    const limiter = new RateLimiter(1, 1000, now, sleep)
    const order: number[] = []
    await Promise.all([1, 2, 3].map((n) => limiter.acquire().then(() => order.push(n))))
    expect(order).toEqual([1, 2, 3])
  })

  it('waits out a pause before sending', async () => {
    const { clock, now, sleep } = fakeClock()
    const limiter = new RateLimiter(10, 1000, now, sleep)
    limiter.pauseUntil(5000)
    await limiter.acquire()
    expect(clock.t).toBe(5000)
  })
})
