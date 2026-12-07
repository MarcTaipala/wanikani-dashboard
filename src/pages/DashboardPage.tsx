import { MistakeList } from '../components/MistakeList'
import { TwoWeekActivity } from '../components/TwoWeekActivity'
import { useMeta } from '../db/hooks'
import { formatDayTime, formatRelative, plural } from '../lib/format'
import { countAvailable, nextReviewSlot } from '../lib/summary'
import { useNow } from '../lib/useNow'
import { useSettings } from '../settings/hooks'
import { useTwoWeekData } from '../stats/hooks'
import { effectiveTimeZone } from '../settings/settings'
import { describeProgress } from '../sync/progress'
import { useSync } from '../sync/syncContext'

export function DashboardPage() {
  const user = useMeta('user')
  const summary = useMeta('summary')
  const baselineAt = useMeta('baselineAt')
  const twoWeekData = useTwoWeekData()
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

      {twoWeekData ? (
        <>
          <TwoWeekActivity twoWeeks={twoWeekData.twoWeeks} baselineAt={baselineAt} timeZone={timeZone} />
          <MistakeList mistakes={twoWeekData.mistakes} />
        </>
      ) : (
        <section className="card" aria-busy="true">
          <p className="muted">Loading your last two weeks…</p>
        </section>
      )}
    </>
  )
}
