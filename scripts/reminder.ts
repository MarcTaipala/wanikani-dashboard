// Daily phone reminder, run by .github/workflows/reminder.yml.
// Checks whether you studied today on WaniKani and sends a push through ntfy:
// praise if you did, encouragement if you didn't.
//
// Environment:
//   WANIKANI_TOKEN  read-only WaniKani API token (repo secret)
//   NTFY_TOPIC      your private ntfy topic name (repo secret)
//   TIMEZONE        IANA zone for "today", e.g. America/New_York (default UTC)
//   NTFY_SERVER     optional, default https://ntfy.sh
//   DRY_RUN=1       print the message instead of sending it
import { WaniKaniClient } from '../src/api/client'
import { dailyMessage } from '../src/notifications/messages'
import { countAvailable } from '../src/lib/summary'
import { dayKey } from '../src/stats/activity'

async function main() {
  const token = process.env.WANIKANI_TOKEN?.trim()
  const topic = process.env.NTFY_TOPIC?.trim()
  const timeZone = process.env.TIMEZONE?.trim() || 'UTC'
  const server = (process.env.NTFY_SERVER?.trim() || 'https://ntfy.sh').replace(/\/$/, '')
  const dryRun = process.env.DRY_RUN === '1'

  if (!token || (!topic && !dryRun)) {
    // Not set up yet: succeed quietly so the scheduled run doesn't email failures.
    console.log('WANIKANI_TOKEN or NTFY_TOPIC is not set; skipping. See docs/phone-push.md.')
    return
  }

  const client = new WaniKaniClient(token, { maxRetries: 2 })
  const now = Date.now()
  const today = dayKey(now, timeZone)
  // Anything from today changed within the last 24 hours; filter to today's date.
  const since = new Date(now - 24 * 60 * 60 * 1000).toISOString()

  const [stats, assignments, summary] = await Promise.all([
    client.getReviewStatistics({ updated_after: since }),
    client.getAssignments({ updated_after: since, started: true }),
    client.getSummary(),
  ])

  const reviewedToday = stats.data.some((s) => s.data_updated_at && dayKey(s.data_updated_at, timeZone) === today)
  const lessonsToday = assignments.data.some(
    (a) => a.data.started_at && dayKey(a.data.started_at, timeZone) === today,
  )
  const studied = reviewedToday || lessonsToday
  const pending = countAvailable(summary.data.reviews, now)

  const message = dailyMessage(studied, today)
  const body = studied || pending === 0 ? message.body : `${message.body} (${pending} reviews waiting.)`

  if (dryRun) {
    console.log(`[dry run] ${message.title}: ${body}`)
    return
  }

  const res = await fetch(`${server}/${encodeURIComponent(topic!)}`, {
    method: 'POST',
    body,
    headers: {
      Title: message.title,
      Tags: studied ? 'tada' : 'muscle',
      Priority: studied ? 'default' : 'high',
      Click: 'https://www.wanikani.com/',
    },
  })
  if (!res.ok) throw new Error(`ntfy returned HTTP ${res.status}`)
  console.log(`Sent: ${message.title} (studied today: ${studied}, pending: ${pending})`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
