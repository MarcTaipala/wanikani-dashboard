import { MistakeList } from '../components/MistakeList'
import { TwoWeekActivity } from '../components/TwoWeekActivity'
import { useMeta } from '../db/hooks'
import { useSettings } from '../settings/hooks'
import { effectiveTimeZone } from '../settings/settings'
import { useTwoWeekData } from '../stats/hooks'
import { describeProgress } from '../sync/progress'
import { useSync } from '../sync/syncContext'

export function DashboardPage() {
  const user = useMeta('user')
  const baselineAt = useMeta('baselineAt')
  const twoWeekData = useTwoWeekData()
  const { status, progress } = useSync()
  const [settings] = useSettings()
  const timeZone = effectiveTimeZone(settings)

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
