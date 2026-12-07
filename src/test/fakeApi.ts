import type {
  Assignment,
  AssignmentData,
  LevelProgression,
  ReviewStatistic,
  ReviewStatisticData,
  Subject,
  SubjectType,
  SummaryData,
  UserData,
} from '../api/types'

const BASE = 'https://api.wanikani.com/v2'

type Res = { id: number; data_updated_at: string | null }

/**
 * In-memory stand-in for the WaniKani API: supports `updated_after`,
 * cursor pagination and the response shapes the client expects.
 */
export class FakeWaniKani {
  user: UserData = makeUser('user-1')
  summary: SummaryData = { lessons: [], next_reviews_at: null, reviews: [] }
  subjects: Subject[] = []
  assignments: Assignment[] = []
  reviewStatistics: ReviewStatistic[] = []
  levelProgressions: LevelProgression[] = []
  perPage = 2
  /** Every URL requested, in order. */
  requests: string[] = []
  /** Authorization headers seen, to check the token is sent. */
  authHeaders: (string | null)[] = []

  fetch: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    this.requests.push(url.toString())
    this.authHeaders.push(new Headers(init?.headers).get('Authorization'))

    const path = url.pathname.replace(/^\/v2/, '')
    switch (path) {
      case '/user':
        return json({ object: 'user', url: url.href, data_updated_at: null, data: this.user })
      case '/summary':
        return json({ object: 'report', url: url.href, data_updated_at: null, data: this.summary })
      case '/subjects':
        return json(this.page(url, this.subjects))
      case '/assignments':
        return json(this.page(url, this.assignments))
      case '/review_statistics':
        return json(this.page(url, this.reviewStatistics))
      case '/level_progressions':
        return json(this.page(url, this.levelProgressions))
      default:
        return json({ error: 'Not found', code: 404 }, 404)
    }
  }

  private page<R extends Res>(url: URL, all: R[]) {
    const updatedAfter = url.searchParams.get('updated_after')
    const afterId = Number(url.searchParams.get('page_after_id') ?? 0)
    const matching = all
      .filter((r) => !updatedAfter || (r.data_updated_at && Date.parse(r.data_updated_at) > Date.parse(updatedAfter)))
      .sort((a, b) => a.id - b.id)
    const rest = matching.filter((r) => r.id > afterId)
    const data = rest.slice(0, this.perPage)
    let nextUrl: string | null = null
    if (rest.length > data.length) {
      const next = new URL(url)
      next.searchParams.set('page_after_id', String(data[data.length - 1].id))
      nextUrl = next.toString()
    }
    return {
      object: 'collection',
      url: url.href,
      pages: { next_url: nextUrl, previous_url: null, per_page: this.perPage },
      total_count: matching.length,
      data_updated_at: null,
      data,
    }
  }
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

export function makeUser(id: string): UserData {
  return {
    id,
    username: `learner-${id}`,
    level: 5,
    profile_url: 'https://www.wanikani.com/users/learner',
    started_at: '2026-01-01T00:00:00.000000Z',
    current_vacation_started_at: null,
    subscription: { active: true, type: 'recurring', max_level_granted: 60, period_ends_at: null },
    preferences: {},
  }
}

export function makeSubject(id: number, type: SubjectType, updatedAt: string, characters = '大'): Subject {
  return {
    id,
    object: type,
    url: `${BASE}/subjects/${id}`,
    data_updated_at: updatedAt,
    data: {
      auxiliary_meanings: [],
      characters,
      created_at: updatedAt,
      document_url: `https://www.wanikani.com/${type}/${id}`,
      hidden_at: null,
      lesson_position: 0,
      level: 1,
      meaning_mnemonic: '',
      meanings: [{ meaning: 'Big', primary: true, accepted_answer: true }],
      slug: String(id),
      spaced_repetition_system_id: 1,
    },
  }
}

export function makeAssignment(
  id: number,
  subjectId: number,
  updatedAt: string,
  data: Partial<AssignmentData> = {},
): Assignment {
  return {
    id,
    object: 'assignment',
    url: `${BASE}/assignments/${id}`,
    data_updated_at: updatedAt,
    data: {
      available_at: null,
      burned_at: null,
      created_at: updatedAt,
      hidden: false,
      passed_at: null,
      resurrected_at: null,
      srs_stage: 1,
      started_at: updatedAt,
      subject_id: subjectId,
      subject_type: 'kanji',
      unlocked_at: updatedAt,
      ...data,
    },
  }
}

export function makeStat(
  id: number,
  subjectId: number,
  updatedAt: string,
  counts: Partial<ReviewStatisticData> = {},
): ReviewStatistic {
  return {
    id,
    object: 'review_statistic',
    url: `${BASE}/review_statistics/${id}`,
    data_updated_at: updatedAt,
    data: {
      created_at: updatedAt,
      hidden: false,
      meaning_correct: 0,
      meaning_current_streak: 0,
      meaning_incorrect: 0,
      meaning_max_streak: 0,
      percentage_correct: 100,
      reading_correct: 0,
      reading_current_streak: 0,
      reading_incorrect: 0,
      reading_max_streak: 0,
      subject_id: subjectId,
      subject_type: 'kanji',
      ...counts,
    },
  }
}
