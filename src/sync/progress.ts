import type { SyncPhase, SyncProgress } from './sync'

const PHASE_LABELS: Record<SyncPhase, string> = {
  user: 'Checking account',
  subjects: 'Subjects',
  level_progressions: 'Levels',
  assignments: 'Assignments',
  review_statistics: 'Review stats',
  summary: 'Upcoming reviews',
  saving: 'Saving',
}

/** e.g. "Subjects 3,000/9,474" or "Saving…". */
export function describeProgress(progress: SyncProgress | null): string {
  if (!progress) return 'Starting…'
  const label = PHASE_LABELS[progress.phase]
  if (progress.total !== undefined && progress.total > 0) {
    return `${label} ${(progress.fetched ?? 0).toLocaleString()}/${progress.total.toLocaleString()}`
  }
  return `${label}…`
}
