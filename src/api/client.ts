import { RateLimiter, realSleep, type Now, type Sleep } from './rateLimiter'
import type {
  ApiErrorBody,
  Assignment,
  Collection,
  LevelProgression,
  ReviewStatistic,
  Subject,
  SummaryResponse,
  UserResponse,
} from './types'

export const API_BASE_URL = 'https://api.wanikani.com/v2'
export const API_REVISION = '20170710'

export class WaniKaniApiError extends Error {
  readonly status: number
  readonly code?: number

  constructor(message: string, status: number, code?: number) {
    super(message)
    this.name = 'WaniKaniApiError'
    this.status = status
    this.code = code
  }
}

/** The token was rejected (HTTP 401). Retrying will not help. */
export class InvalidTokenError extends WaniKaniApiError {
  constructor() {
    super('WaniKani rejected the API token. Check that it was copied correctly and has not been revoked.', 401)
    this.name = 'InvalidTokenError'
  }
}

export type QueryValue = string | number | boolean | readonly (string | number)[] | null | undefined
export type Query = Record<string, QueryValue>

export interface ClientOptions {
  fetch?: typeof fetch
  baseUrl?: string
  /** Stay a little under the documented 60/min so other WaniKani apps have headroom. */
  requestsPerMinute?: number
  maxRetries?: number
  sleep?: Sleep
  now?: Now
  /**
   * Browser cache mode. `no-cache` makes the browser revalidate with the ETag it
   * already has, so unchanged data costs a 304 instead of a full download.
   * Left unset outside the browser, where fetch may not support it.
   */
  cacheMode?: RequestCache
}

export interface PageProgress {
  path: string
  fetched: number
  total: number
}

const RETRYABLE_STATUS = new Set([500, 502, 503, 504])

export class WaniKaniClient {
  private readonly token: string
  private readonly fetchImpl: typeof fetch
  private readonly baseUrl: string
  private readonly origin: string
  private readonly maxRetries: number
  private readonly sleep: Sleep
  private readonly now: Now
  private readonly cacheMode: RequestCache | undefined
  private readonly limiter: RateLimiter

  /** Number of HTTP requests sent, including retries. Useful for diagnostics and tests. */
  requestCount = 0

  constructor(token: string, options: ClientOptions = {}) {
    if (!token.trim()) throw new Error('An API token is required.')
    this.token = token.trim()
    this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis)
    this.baseUrl = (options.baseUrl ?? API_BASE_URL).replace(/\/$/, '')
    this.origin = new URL(this.baseUrl).origin
    this.maxRetries = options.maxRetries ?? 5
    this.sleep = options.sleep ?? realSleep
    this.now = options.now ?? Date.now
    // Only in a page: the service worker and Node use fetch's defaults.
    const inPage = (globalThis as { window?: unknown }).window !== undefined
    this.cacheMode = options.cacheMode ?? (inPage ? 'no-cache' : undefined)
    this.limiter = new RateLimiter(options.requestsPerMinute ?? 55, 60_000, this.now, this.sleep)
  }

  // ---- Endpoints ---------------------------------------------------------

  getUser(signal?: AbortSignal): Promise<UserResponse> {
    return this.request<UserResponse>('/user', undefined, signal)
  }

  getSummary(signal?: AbortSignal): Promise<SummaryResponse> {
    return this.request<SummaryResponse>('/summary', undefined, signal)
  }

  getSubjects(query?: Query, onProgress?: (p: PageProgress) => void, signal?: AbortSignal) {
    return this.getAll<Subject>('/subjects', query, onProgress, signal)
  }

  getAssignments(query?: Query, onProgress?: (p: PageProgress) => void, signal?: AbortSignal) {
    return this.getAll<Assignment>('/assignments', query, onProgress, signal)
  }

  getReviewStatistics(query?: Query, onProgress?: (p: PageProgress) => void, signal?: AbortSignal) {
    return this.getAll<ReviewStatistic>('/review_statistics', query, onProgress, signal)
  }

  getLevelProgressions(query?: Query, onProgress?: (p: PageProgress) => void, signal?: AbortSignal) {
    return this.getAll<LevelProgression>('/level_progressions', query, onProgress, signal)
  }

  // ---- Generic helpers ---------------------------------------------------

  /** Follow `next_url` until the collection is exhausted. */
  async getAll<R>(
    path: string,
    query?: Query,
    onProgress?: (p: PageProgress) => void,
    signal?: AbortSignal,
  ): Promise<{ data: R[]; totalCount: number }> {
    const data: R[] = []
    let url: string | null = this.buildUrl(path, query)
    let totalCount = 0
    while (url) {
      const page: Collection<R> = await this.request<Collection<R>>(url, undefined, signal)
      data.push(...page.data)
      totalCount = page.total_count
      onProgress?.({ path, fetched: data.length, total: totalCount })
      url = page.pages.next_url
    }
    return { data, totalCount }
  }

  /** GET a path (relative to the API base) or an absolute API URL such as `next_url`. */
  async request<T>(pathOrUrl: string, query?: Query, signal?: AbortSignal): Promise<T> {
    const url = this.buildUrl(pathOrUrl, query)
    for (let attempt = 0; ; attempt++) {
      await this.limiter.acquire()
      signal?.throwIfAborted()

      let response: Response
      try {
        this.requestCount++
        response = await this.fetchImpl(url, {
          headers: {
            Authorization: `Bearer ${this.token}`,
            'Wanikani-Revision': API_REVISION,
          },
          signal,
          ...(this.cacheMode ? { cache: this.cacheMode } : {}),
        })
      } catch (error) {
        if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) throw error
        // Network failure: retry with back-off.
        if (attempt >= this.maxRetries) throw error
        await this.sleep(this.backoff(attempt))
        continue
      }

      if (response.ok) return (await response.json()) as T

      if (response.status === 401) throw new InvalidTokenError()

      if (response.status === 429 && attempt < this.maxRetries) {
        const wait = this.rateLimitWait(response, attempt)
        this.limiter.pauseUntil(this.now() + wait)
        continue
      }

      if (RETRYABLE_STATUS.has(response.status) && attempt < this.maxRetries) {
        await this.sleep(this.backoff(attempt))
        continue
      }

      throw await this.toError(response)
    }
  }

  private buildUrl(pathOrUrl: string, query?: Query): string {
    const url = /^https?:\/\//i.test(pathOrUrl)
      ? new URL(pathOrUrl)
      : new URL(this.baseUrl + (pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`))

    // Never send the token anywhere but the WaniKani API, even if a next_url says otherwise.
    if (url.origin !== this.origin) {
      throw new Error(`Refusing to send the API token to ${url.origin}.`)
    }

    for (const [key, value] of Object.entries(query ?? {})) {
      if (value === undefined || value === null) continue
      url.searchParams.set(key, Array.isArray(value) ? value.join(',') : String(value))
    }
    return url.toString()
  }

  private backoff(attempt: number): number {
    return Math.min(30_000, 1_000 * 2 ** attempt)
  }

  private rateLimitWait(response: Response, attempt: number): number {
    // RateLimit-Reset is epoch seconds. Browsers only expose it if the server allows
    // that header over CORS, so fall back to back-off when it is missing.
    const reset = Number(response.headers.get('RateLimit-Reset'))
    if (Number.isFinite(reset) && reset > 0) {
      return Math.max(1_000, reset * 1_000 - this.now() + 500)
    }
    return Math.max(5_000, this.backoff(attempt + 2))
  }

  private async toError(response: Response): Promise<WaniKaniApiError> {
    let body: Partial<ApiErrorBody> | undefined
    try {
      body = (await response.json()) as Partial<ApiErrorBody>
    } catch {
      body = undefined
    }
    const message = body?.error ?? `WaniKani API request failed with HTTP ${response.status}.`
    return new WaniKaniApiError(message, response.status, body?.code)
  }
}
