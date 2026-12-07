import { formatDate, formatDayKey, plural } from '../lib/format'
import { useSettings } from '../settings/hooks'
import type { DayActivity, TwoWeeks, WeekActivity } from '../stats/activity'
import { ColumnChart, type Segment } from './ColumnChart'

const REVIEW_SEGMENTS: Segment[] = [
  {
    name: 'Without mistakes',
    color: 'var(--series-clean)',
    value: (d) => d.reviews - d.reviewsWithMistakes,
  },
  { name: 'With mistakes', color: 'var(--series-missed)', value: (d) => d.reviewsWithMistakes },
]

const LESSON_SEGMENTS: Segment[] = [{ name: 'Lessons', color: 'var(--series-lessons)', value: (d) => d.lessons }]

function describeDay(day: DayActivity): string {
  const label = formatDayKey(day.key)
  if (day.future) return `${label}: still to come`
  const parts = [
    `${label}: ${plural(day.reviews, 'review')}`,
    day.reviewsWithMistakes > 0 ? `${day.reviewsWithMistakes} with mistakes` : null,
    plural(day.lessons, 'lesson'),
  ].filter(Boolean)
  return parts.join(', ') + (day.estimated ? ' (reviews reconstructed)' : '')
}

interface Props {
  twoWeeks: TwoWeeks
  baselineAt: string
  timeZone: string
}

export function TwoWeekActivity({ twoWeeks, baselineAt, timeZone }: Props) {
  const [{ goals }] = useSettings()
  const days = [...twoWeeks.lastWeek.days, ...twoWeeks.thisWeek.days]
  const anyEstimated = twoWeeks.lastWeek.estimated || twoWeeks.thisWeek.estimated

  return (
    <section className="card">
      <div className="section-head">
        <h2>Last two weeks</h2>
        <ul className="legend" aria-label="Legend">
          <li>
            <span className="swatch" style={{ background: 'var(--series-clean)' }} /> Reviews without mistakes
          </li>
          <li>
            <span className="swatch" style={{ background: 'var(--series-missed)' }} /> Reviews with mistakes
          </li>
          {anyEstimated && (
            <li>
              <span className="swatch band" /> Reconstructed
            </li>
          )}
        </ul>
      </div>

      <ColumnChart
        label="Reviews per day, last week and this week"
        days={days}
        segments={REVIEW_SEGMENTS}
        plotHeight={150}
        showWeekLabels
        describeDay={describeDay}
      />
      <h3 className="chart-title">Lessons</h3>
      <ColumnChart
        label="Lessons per day, last week and this week"
        days={days}
        segments={LESSON_SEGMENTS}
        plotHeight={56}
        showDayLabels
        describeDay={describeDay}
      />

      <WeekComparison
        lastWeek={twoWeeks.lastWeek}
        thisWeek={twoWeeks.thisWeek}
        weeklyLessonGoal={goals.weeklyLessons}
      />

      {anyEstimated && (
        <p className="fine-print">
          * Tracking started {formatDate(baselineAt, timeZone)}. WaniKani doesn't keep a review history, so reviews
          before then are reconstructed from each item's most recent review. Earlier reviews of the same item aren't
          known, so those counts are lower bounds. Lessons are exact.
        </p>
      )}

      <details className="table-view">
        <summary>Show as table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Day</th>
              <th scope="col">Reviews</th>
              <th scope="col">With mistakes</th>
              <th scope="col">Lessons</th>
            </tr>
          </thead>
          <tbody>
            {days
              .filter((d) => !d.future)
              .map((d) => (
                <tr key={d.key}>
                  <th scope="row">
                    {formatDayKey(d.key)}
                    {d.estimated ? ' *' : ''}
                  </th>
                  <td>{d.reviews}</td>
                  <td>{d.reviewsWithMistakes}</td>
                  <td>{d.lessons}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}

function accuracy(week: WeekActivity): string {
  if (week.reviews === 0) return '—'
  return `${Math.round(((week.reviews - week.reviewsWithMistakes) / week.reviews) * 100)}%`
}

function WeekComparison({
  lastWeek,
  thisWeek,
  weeklyLessonGoal,
}: {
  lastWeek: WeekActivity
  thisWeek: WeekActivity
  weeklyLessonGoal: number
}) {
  const mark = (week: WeekActivity) => (week.estimated ? ' *' : '')
  const lessons = (week: WeekActivity) =>
    weeklyLessonGoal > 0 ? `${week.lessons} / ${weeklyLessonGoal}` : String(week.lessons)

  const rows: { label: string; value: (w: WeekActivity) => string; estimable: boolean }[] = [
    { label: 'Reviews', value: (w) => w.reviews.toLocaleString(), estimable: true },
    { label: 'Reviews with mistakes', value: (w) => w.reviewsWithMistakes.toLocaleString(), estimable: true },
    { label: 'Accuracy', value: accuracy, estimable: true },
    { label: weeklyLessonGoal > 0 ? 'Lessons (goal)' : 'Lessons', value: lessons, estimable: false },
    { label: 'Days studied', value: (w) => `${w.daysStudied} / 7`, estimable: false },
  ]

  return (
    <table className="week-table">
      <thead>
        <tr>
          <th scope="col">
            <span className="visually-hidden">Measure</span>
          </th>
          <th scope="col">Last week</th>
          <th scope="col">This week</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th scope="row">{row.label}</th>
            <td>
              {row.value(lastWeek)}
              {row.estimable ? mark(lastWeek) : ''}
            </td>
            <td>
              {row.value(thisWeek)}
              {row.estimable ? mark(thisWeek) : ''}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
