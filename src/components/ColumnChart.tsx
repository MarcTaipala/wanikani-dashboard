import { useState } from 'react'
import { formatWeekdayNarrow } from '../lib/format'
import { niceTicks } from '../lib/ticks'
import { useElementWidth } from '../lib/useElementWidth'
import type { DayActivity } from '../stats/activity'

export interface Segment {
  name: string
  /** CSS color, normally a var(--series-…) token. */
  color: string
  value: (day: DayActivity) => number
}

interface Props {
  /** Accessible name for the whole chart. */
  label: string
  days: DayActivity[]
  /** Stacked bottom to top. */
  segments: Segment[]
  plotHeight: number
  showWeekLabels?: boolean
  showDayLabels?: boolean
  /** Text for the tooltip and the column's accessible name. */
  describeDay: (day: DayActivity) => string
}

const LEFT = 34
const RIGHT = 4
const WEEK_LABELS = 22
const DAY_LABELS = 36
const SEGMENT_GAP = 2
const RADIUS = 4
const MAX_BAR = 24

/** Rect with rounded top corners and a square base. */
function topRoundedPath(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`
}

/**
 * Daily stacked columns across two weeks: hairline grid, 3 ticks, a divider
 * between the weeks, a shaded band over reconstructed days, and a hover /
 * keyboard tooltip per day.
 */
export function ColumnChart({ label, days, segments, plotHeight, showWeekLabels, showDayLabels, describeDay }: Props) {
  const [ref, width] = useElementWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)

  const top = showWeekLabels ? WEEK_LABELS : 8
  const height = top + plotHeight + (showDayLabels ? DAY_LABELS : 6)
  const baseline = top + plotHeight
  const n = days.length
  const band = width > 0 ? (width - LEFT - RIGHT) / n : 0
  const barWidth = Math.max(4, Math.min(MAX_BAR, band * 0.6))
  const colX = (i: number) => LEFT + i * band

  const totals = days.map((d) => segments.reduce((s, seg) => s + seg.value(d), 0))
  const ticks = niceTicks(Math.max(0, ...totals))
  const yMax = ticks[2]
  const scale = (v: number) => (v / yMax) * plotHeight

  const estimated = days.map((d, i) => (d.estimated && !d.future ? i : -1)).filter((i) => i >= 0)

  return (
    <div className="column-chart" ref={ref}>
      {width > 0 && (
        <svg width={width} height={height} role="group" aria-label={label}>
          {estimated.length > 0 && (
            <rect
              className="chart-band"
              x={colX(estimated[0])}
              y={top}
              width={colX(estimated[estimated.length - 1] + 1) - colX(estimated[0])}
              height={plotHeight}
            />
          )}
          {active !== null && (
            <rect className="chart-hover" x={colX(active)} y={top} width={band} height={plotHeight} rx={4} />
          )}

          {ticks.map((t) => (
            <g key={t}>
              <line
                className={t === 0 ? 'chart-axis' : 'chart-grid'}
                x1={LEFT}
                x2={width - RIGHT}
                y1={baseline - scale(t)}
                y2={baseline - scale(t)}
              />
              <text className="chart-tick" x={LEFT - 8} y={baseline - scale(t)} textAnchor="end" dominantBaseline="middle">
                {t.toLocaleString()}
              </text>
            </g>
          ))}

          {n === 14 && <line className="chart-divider" x1={colX(7)} x2={colX(7)} y1={top - 4} y2={baseline} />}
          {showWeekLabels && n === 14 && (
            <>
              <text className="chart-week-label" x={colX(3.5)} y={13} textAnchor="middle">
                Last week
              </text>
              <text className="chart-week-label" x={colX(10.5)} y={13} textAnchor="middle">
                This week
              </text>
            </>
          )}

          {days.map((day, i) => {
            const x = colX(i) + (band - barWidth) / 2
            const drawn = segments.map((seg) => seg.value(day))
            const lastNonZero = drawn.reduce((last, v, idx) => (v > 0 ? idx : last), -1)
            let cursor = baseline
            let first = true
            return (
              <g key={day.key}>
                {segments.map((seg, idx) => {
                  const v = drawn[idx]
                  if (v <= 0) return null
                  let h = Math.max(2, scale(v))
                  if (!first) {
                    cursor -= SEGMENT_GAP
                    h = Math.max(1, h - SEGMENT_GAP)
                  }
                  first = false
                  const y = cursor - h
                  cursor = y
                  return idx === lastNonZero ? (
                    <path key={seg.name} d={topRoundedPath(x, y, barWidth, h, RADIUS)} fill={seg.color} />
                  ) : (
                    <rect key={seg.name} x={x} y={y} width={barWidth} height={h} fill={seg.color} />
                  )
                })}
                {showDayLabels && (
                  <g className={day.future ? 'chart-day future' : 'chart-day'}>
                    <text x={colX(i) + band / 2} y={baseline + 15} textAnchor="middle">
                      {formatWeekdayNarrow(day.key)}
                    </text>
                    <text x={colX(i) + band / 2} y={baseline + 29} textAnchor="middle">
                      {Number(day.key.slice(8))}
                    </text>
                  </g>
                )}
              </g>
            )
          })}

          {/* Hit targets: the full column, bigger than the bar. */}
          {days.map((day, i) => (
            <rect
              key={day.key}
              className="chart-hit"
              x={colX(i)}
              y={top}
              width={band}
              height={plotHeight}
              tabIndex={0}
              role="img"
              aria-label={describeDay(day)}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            />
          ))}
        </svg>
      )}

      {active !== null && width > 0 && (
        <div
          className="chart-tooltip"
          role="presentation"
          style={{
            left: Math.min(Math.max(colX(active) + band / 2, 90), width - 90),
            top: Math.max(0, baseline - scale(totals[active]) - 10),
          }}
        >
          {describeDay(days[active])}
        </div>
      )}
    </div>
  )
}
