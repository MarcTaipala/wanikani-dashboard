export type Sleep = (ms: number) => Promise<void>
export type Now = () => number

export const realSleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Sliding-window rate limiter. WaniKani allows 60 requests per minute; callers
 * wait their turn in order, and a 429 can pause everyone until the server's reset.
 */
export class RateLimiter {
  private readonly limit: number
  private readonly windowMs: number
  private readonly now: Now
  private readonly sleep: Sleep
  private stamps: number[] = []
  private pausedUntil = 0
  private queue: Promise<void> = Promise.resolve()

  constructor(limit: number, windowMs: number, now: Now = Date.now, sleep: Sleep = realSleep) {
    this.limit = limit
    this.windowMs = windowMs
    this.now = now
    this.sleep = sleep
  }

  /** Resolves when a request may be sent. Callers are served first come, first served. */
  acquire(): Promise<void> {
    const turn = this.queue.then(() => this.waitForSlot())
    // Keep the chain alive even if one waiter rejects.
    this.queue = turn.catch(() => undefined)
    return turn
  }

  /** Stop all requests until the given epoch-milliseconds time. */
  pauseUntil(time: number): void {
    this.pausedUntil = Math.max(this.pausedUntil, time)
  }

  private async waitForSlot(): Promise<void> {
    for (;;) {
      const now = this.now()
      if (now < this.pausedUntil) {
        await this.sleep(this.pausedUntil - now)
        continue
      }
      this.stamps = this.stamps.filter((t) => now - t < this.windowMs)
      if (this.stamps.length < this.limit) {
        this.stamps.push(now)
        return
      }
      await this.sleep(this.stamps[0] + this.windowMs - now)
    }
  }
}
