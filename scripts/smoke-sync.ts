// Runs the real sync engine against the live WaniKani API, twice, using an
// in-memory database. Checks that the first sync downloads everything and the
// second only asks for changes.
//
// Usage: npm run smoke
// The token is read from WANIKANI_TOKEN, or asked for without echoing it.
import 'fake-indexeddb/auto'
import readline from 'node:readline'
import { WaniKaniClient } from '../src/api/client'
import { WaniKaniDb } from '../src/db/db'
import { syncAll, type SyncResult } from '../src/sync/sync'

const INPUT_CLOSED = 'Input closed before a token was entered.'

/** Read one line without echoing it. Every way out (Enter, Ctrl+C, EOF) settles the promise. */
function askHidden(question: string): Promise<string> {
  const stdin = process.stdin
  process.stdout.write(question)

  if (!stdin.isTTY) {
    // Piped input: take the first line.
    return new Promise((resolve, reject) => {
      const rl = readline.createInterface({ input: stdin })
      let answered = false
      rl.once('line', (line) => {
        answered = true
        rl.close()
        process.stdout.write('\n')
        resolve(line.trim())
      })
      rl.once('close', () => {
        if (!answered) reject(new Error(INPUT_CLOSED))
      })
    })
  }

  return new Promise((resolve, reject) => {
    let value = ''
    const finish = (error?: Error) => {
      stdin.off('data', onData)
      stdin.off('end', onEnd)
      stdin.setRawMode(false)
      stdin.pause()
      process.stdout.write('\n')
      if (error) reject(error)
      else resolve(value.trim())
    }
    const onEnd = () => finish(new Error(INPUT_CLOSED))
    const onData = (chunk: string) => {
      // Drop bracketed-paste markers some terminals wrap around pasted text.
      // oxlint-disable-next-line no-control-regex -- matching the ESC character is the point
      for (const ch of chunk.replace(/\x1b\[20[01]~/g, '')) {
        if (ch === '\r' || ch === '\n') return finish()
        if (ch === '\x03') return finish(new Error('Cancelled with Ctrl+C.'))
        if (ch === '\x04' || ch === '\x1a') return finish(new Error(INPUT_CLOSED))
        if (ch === '\x7f' || ch === '\b') value = value.slice(0, -1)
        else if (ch >= ' ') value += ch
      }
    }
    stdin.setEncoding('utf8')
    stdin.setRawMode(true)
    stdin.on('data', onData)
    stdin.on('end', onEnd)
    stdin.resume()
  })
}

function describe(label: string, r: SyncResult, ms: number) {
  console.log(`\n${label}`)
  console.log(`  first sync:        ${r.firstSync}`)
  console.log(`  HTTP requests:     ${r.requests}`)
  console.log(`  time:              ${(ms / 1000).toFixed(1)}s`)
  console.log(
    `  records received:  subjects ${r.changed.subjects}, assignments ${r.changed.assignments}, ` +
      `review stats ${r.changed.reviewStatistics}, levels ${r.changed.levelProgressions}`,
  )
  console.log(`  study events:      ${r.newEvents}`)
}

async function main() {
  const token = process.env.WANIKANI_TOKEN?.trim() || (await askHidden('WaniKani API token (input hidden): '))
  if (!token) throw new Error('No token given.')
  console.log(`Token received (${token.length} characters). Syncing...`)

  const client = new WaniKaniClient(token)
  const db = new WaniKaniDb('smoke-test')
  const onProgress = (p: { phase: string; fetched?: number; total?: number }) => {
    const counts = p.total !== undefined ? ` ${p.fetched}/${p.total}` : ''
    process.stdout.write(`\r  ${p.phase}${counts}                    `)
  }

  let t = Date.now()
  const first = await syncAll(client, db, { onProgress })
  describe('Sync 1 (full download)', first, Date.now() - t)

  t = Date.now()
  const second = await syncAll(client, db, { onProgress })
  describe('Sync 2 (changes only)', second, Date.now() - t)

  const user = await db.getMeta('user')
  const summary = await db.getMeta('summary')
  const now = Date.now()
  const weekAgo = now - 7 * 24 * 60 * 60 * 1000
  const lessonsThisWeek = await db.assignments
    .filter((a) => !!a.data.started_at && Date.parse(a.data.started_at) >= weekAgo)
    .count()
  const reviewsNow = (summary?.reviews ?? [])
    .filter((r) => Date.parse(r.available_at) <= now)
    .reduce((n, r) => n + r.subject_ids.length, 0)

  console.log('\nCached data')
  console.log(`  level:                  ${user?.level}`)
  console.log(`  subjects cached:        ${await db.subjects.count()}`)
  console.log(`  assignments cached:     ${await db.assignments.count()}`)
  console.log(`  review stats cached:    ${await db.reviewStatistics.count()}`)
  console.log(`  lessons in last 7 days: ${lessonsThisWeek}`)
  console.log(`  reviews available now:  ${reviewsNow}`)
  console.log(`  next reviews at:        ${summary?.next_reviews_at ?? 'n/a'}`)
  console.log('\nSmoke test finished.')
}

let settled = false
// If Node runs out of work while main() is still pending, say so instead of exiting silently.
process.on('beforeExit', () => {
  if (!settled) {
    console.error('\nSmoke test stopped before finishing (nothing left to wait on).')
    process.exitCode = 1
    settled = true
  }
})

main()
  .catch((error: unknown) => {
    console.error(`\nSmoke test failed: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  })
  .finally(() => {
    settled = true
  })
