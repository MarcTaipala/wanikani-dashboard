import type { SummaryData } from '../api/types'

type Entries = SummaryData['reviews']

/** Number of subjects whose slot has opened by `now`. */
export function countAvailable(entries: Entries | undefined, now: number = Date.now()): number {
  let total = 0
  for (const entry of entries ?? []) {
    if (Date.parse(entry.available_at) <= now) total += entry.subject_ids.length
  }
  return total
}

/**
 * The next time new reviews become available after `now`, with how many.
 * The summary's `next_reviews_at` can point at a slot that is already open,
 * so this looks at the hourly entries instead.
 */
export function nextReviewSlot(entries: Entries | undefined, now: number = Date.now()) {
  for (const entry of entries ?? []) {
    if (Date.parse(entry.available_at) > now && entry.subject_ids.length > 0) {
      return { at: entry.available_at, count: entry.subject_ids.length }
    }
  }
  return null
}
