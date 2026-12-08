import Dexie, { type EntityTable } from 'dexie'
import type {
  Assignment,
  LevelProgression,
  ReviewStatistic,
  Subject,
  SubjectType,
  SummaryData,
  UserData,
} from '../api/types'

/**
 * One detected change in a subject's review statistics between two syncs.
 * WaniKani no longer serves review history, so this log is how the app knows
 * what you reviewed and got wrong.
 */
export interface StudyEvent {
  id?: number
  subjectId: number
  subjectType: SubjectType
  /** When WaniKani recorded the change (the review statistic's data_updated_at). */
  at: string
  /** When this app noticed the change. */
  detectedAt: string
  /** Completed reviews. Usually 1; more if several happened between syncs. */
  reviews: number
  meaningIncorrect: number
  readingIncorrect: number
  /** SRS stage before and after, when the assignment changed in the same sync. */
  srsBefore: number | null
  srsAfter: number | null
  /**
   * 'live': measured by diffing two syncs (exact).
   * 'backfill': reconstructed from an item's most recent review when tracking
   * started; only the latest review per item is known, and a mistake count of
   * 1 can mean "at least 1". Missing on events stored before backfill existed.
   */
  source?: 'live' | 'backfill'
}

export interface MetaRow {
  key: string
  value: unknown
}

/** Keys used in the `meta` table, with their value types. */
export interface MetaValues {
  user: UserData
  summary: SummaryData
  /** WaniKani user id of the cached data. A different id means a different account. */
  userId: string
  /** Set once the first full sync finishes. Changes are only logged after this. */
  baselineAt: string
  /** Set once reviews from before baselineAt have been reconstructed. */
  backfillDoneAt: string
  lastSyncAt: string
  /** What the service worker needs for background check-ins (it can't read localStorage). */
  workerConfig: {
    token: string | null
    enabled: boolean
    dailyTime: string
    timeZone: string
    name: string
  }
  /** Day key of the last daily check-in, shared by page and service worker. */
  dailyNotifiedKey: string
  'cursor:subjects': string
  'cursor:assignments': string
  'cursor:review_statistics': string
  'cursor:level_progressions': string
}
export type MetaKey = keyof MetaValues

export class WaniKaniDb extends Dexie {
  declare subjects: EntityTable<Subject, 'id'>
  declare assignments: EntityTable<Assignment, 'id'>
  declare reviewStatistics: EntityTable<ReviewStatistic, 'id'>
  declare levelProgressions: EntityTable<LevelProgression, 'id'>
  declare events: EntityTable<StudyEvent, 'id'>
  declare meta: EntityTable<MetaRow, 'key'>

  constructor(name = 'wanikani-dashboard') {
    super(name)
    this.version(1).stores({
      subjects: 'id, object, data.level',
      assignments: 'id, data.subject_id, data.started_at, data.srs_stage',
      reviewStatistics: 'id, data.subject_id',
      levelProgressions: 'id, data.level',
      events: '++id, at, subjectId',
      meta: 'key',
    })
  }

  async getMeta<K extends MetaKey>(key: K): Promise<MetaValues[K] | undefined> {
    const row = await this.meta.get(key)
    return row?.value as MetaValues[K] | undefined
  }

  async setMeta<K extends MetaKey>(key: K, value: MetaValues[K]): Promise<void> {
    await this.meta.put({ key, value })
  }

  /** Remove every cached record, e.g. when the token belongs to a different account. */
  async clearAll(): Promise<void> {
    await this.transaction('rw', this.tables, async () => {
      await Promise.all(this.tables.map((table) => table.clear()))
    })
  }
}

let instance: WaniKaniDb | undefined

/** Shared database for the app. Tests create their own `WaniKaniDb` instead. */
export function getDb(): WaniKaniDb {
  instance ??= new WaniKaniDb()
  return instance
}
