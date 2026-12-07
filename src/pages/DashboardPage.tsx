import { useEventCount, useMeta } from '../db/hooks'
import { formatDate, formatDayTime, formatRelative, plural } from '../lib/format'
import { countAvailable, nextReviewSlot } from '../lib/summary'
import { useNow } from '../lib/useNow'
import { useSettings } from '../settings/hooks'
import { effectiveTimeZone } from '../settings/settings'
import { describeProgress } from '../sync/progress'
import { useSync } from '../sync/syncContext'

export function DashboardPage() {
  const user = useMeta('user')
  const summary = useMeta('summary')
  const baselineAt = useMeta('baselineAt')
  const eventCount = useEventCount()
  const { status, progress } = useSync()
  const [settings] = useSettings()
  const timeZone = effectiveTimeZone(settings)
  const now = useNow()

  // First sync still running: nothing to show yet except progress.
  if (!baselineAt) {
    if (status === 'error') {
      return (
        <section className="card first-sync">
          <h1>Your data hasn't been downloaded yet</h1>
          <p className="lead">
            The first sync didn't finish. Fix the problem shown above, then click "Sync now" to try again.
          </p>
        </section>
      )
    }
    return (
      <section className="card first-sync">
        <h1>Downloading your WaniKani data</h1>
        <p className="lead">
          The first sync fetches every subject plus your progress. It usually takes under a minute; after that,
          syncs only fetch what changed.
        </p>
        {status === 'syncing' && <p className="progress-text">{describeProgress(progress)}</p>}
        {status === 'syncing' && <div className="progress-bar indeterminate" aria-hidden="true" />}
      </section>
    )
  }

  const reviewsNow = countAvailable(summary?.reviews, now)
  const lessonsNow = countAvailable(summary?.lessons, now)
  const next = nextReviewSlot(summary?.reviews, now)

  return (
    <>
      <section className="page-heading">
        <h1>
          おかえり{user ? `, ${user.username}` : ''}
          {user && <span className="level-badge">Level {user.level}</span>}
        </h1>
        {user?.current_vacation_started_at && (
          <p className="muted">Vacation mode is on, so reviews are paused.</p>
        )}
      </section>

      <section className="stat-grid" aria-label="Right now">
        <div className="card stat">
          <span className="stat-label">Reviews available</span>
          <span className="stat-value">{reviewsNow.toLocaleString()}</span>
          <a className="stat-link" href="https://www.wanikani.com/subjects/review" target="_blank" rel="noreferrer">
            Start reviews ↗
          </a>
        </div>
        <div className="card stat">
          <span className="stat-label">Lessons available</span>
          <span className="stat-value">{lessonsNow.toLocaleString()}</span>
          <a className="stat-link" href="https://www.wanikani.com/subjects/lesson" target="_blank" rel="noreferrer">
            Start lessons ↗
          </a>
        </div>
        <div className="card stat">
          <span className="stat-label">Next reviews</span>
          {next ? (
            <>
              <span className="stat-value small">{formatDayTime(next.at, timeZone)}</span>
              <span className="muted">
                {plural(next.count, 'item')} {formatRelative(next.at, now)}
              </span>
            </>
          ) : (
            <span className="stat-value small">None in the next 24 h</span>
          )}
        </div>
      </section>

      <section className="card">
        <h2>Weekly activity and mistakes</h2>
        <p>
          WaniKani doesn't keep a review history, so this dashboard builds its own by comparing your stats at each
          sync. It has been tracking since <strong>{formatDate(baselineAt, timeZone)}</strong> and has logged{' '}
          <strong>{plural(eventCount ?? 0, 'item review')}</strong> so far.
        </p>
        <p className="muted">
          Reviews you do with this tab closed are still picked up at the next sync. Week-by-week charts and your
          mistakes list will appear here.
        </p>
      </section>
    </>
  )
}
