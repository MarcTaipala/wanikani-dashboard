// Types for the WaniKani API v2, revision 20170710.
// Only the fields this app uses are typed strictly; the rest pass through untouched.
// https://docs.api.wanikani.com/20170710/

export type SubjectType = 'radical' | 'kanji' | 'vocabulary' | 'kana_vocabulary'

/** Every single resource is wrapped like this. */
export interface Resource<O extends string, D> {
  id: number
  object: O
  url: string
  data_updated_at: string | null
  data: D
}

/** Response shape of every collection endpoint. */
export interface Collection<R> {
  object: 'collection'
  url: string
  pages: {
    next_url: string | null
    previous_url: string | null
    per_page: number
  }
  total_count: number
  data_updated_at: string | null
  data: R[]
}

/** Response shape of single-object endpoints such as /user and /summary. */
export interface SingleResponse<O extends string, D> {
  object: O
  url: string
  data_updated_at: string | null
  data: D
}

// ---- User ----------------------------------------------------------------

export interface UserData {
  id: string
  username: string
  level: number
  profile_url: string
  started_at: string
  current_vacation_started_at: string | null
  subscription: {
    active: boolean
    type: 'free' | 'recurring' | 'lifetime' | 'unknown'
    max_level_granted: number
    period_ends_at: string | null
  }
  preferences: Record<string, unknown>
}
export type UserResponse = SingleResponse<'user', UserData>

// ---- Summary -------------------------------------------------------------

export interface SummaryData {
  lessons: { available_at: string; subject_ids: number[] }[]
  next_reviews_at: string | null
  reviews: { available_at: string; subject_ids: number[] }[]
}
export type SummaryResponse = SingleResponse<'report', SummaryData>

// ---- Subjects ------------------------------------------------------------

export interface Meaning {
  meaning: string
  primary: boolean
  accepted_answer: boolean
}

export interface AuxiliaryMeaning {
  meaning: string
  type: 'whitelist' | 'blacklist'
}

export interface Reading {
  reading: string
  primary: boolean
  accepted_answer: boolean
  /** Kanji only. */
  type?: 'onyomi' | 'kunyomi' | 'nanori'
}

export interface SubjectData {
  auxiliary_meanings: AuxiliaryMeaning[]
  /** Null for some image-only radicals. */
  characters: string | null
  created_at: string
  document_url: string
  hidden_at: string | null
  lesson_position: number
  level: number
  meaning_mnemonic: string
  meanings: Meaning[]
  slug: string
  spaced_repetition_system_id: number
  // Type-specific fields (optional because they vary by subject type).
  readings?: Reading[]
  component_subject_ids?: number[]
  amalgamation_subject_ids?: number[]
  visually_similar_subject_ids?: number[]
  reading_mnemonic?: string
  meaning_hint?: string | null
  reading_hint?: string | null
  parts_of_speech?: string[]
  context_sentences?: { en: string; ja: string }[]
  character_images?: { url: string; content_type: string; metadata: Record<string, unknown> }[]
  [key: string]: unknown
}

export type Subject = Resource<SubjectType, SubjectData>

// ---- Assignments ---------------------------------------------------------

export interface AssignmentData {
  available_at: string | null
  burned_at: string | null
  created_at: string
  hidden: boolean
  passed_at: string | null
  resurrected_at: string | null
  srs_stage: number
  /** When the lesson was completed. */
  started_at: string | null
  subject_id: number
  subject_type: SubjectType
  unlocked_at: string | null
}

export type Assignment = Resource<'assignment', AssignmentData>

// ---- Review statistics ---------------------------------------------------

export interface ReviewStatisticData {
  created_at: string
  hidden: boolean
  meaning_correct: number
  meaning_current_streak: number
  meaning_incorrect: number
  meaning_max_streak: number
  percentage_correct: number
  reading_correct: number
  reading_current_streak: number
  reading_incorrect: number
  reading_max_streak: number
  subject_id: number
  subject_type: SubjectType
}

export type ReviewStatistic = Resource<'review_statistic', ReviewStatisticData>

// ---- Level progressions --------------------------------------------------

export interface LevelProgressionData {
  abandoned_at: string | null
  completed_at: string | null
  created_at: string
  level: number
  passed_at: string | null
  started_at: string | null
  unlocked_at: string | null
}

export type LevelProgression = Resource<'level_progression', LevelProgressionData>

// ---- Errors --------------------------------------------------------------

export interface ApiErrorBody {
  error: string
  code: number
}
