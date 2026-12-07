import { useState } from 'react'
import type { Subject } from '../api/types'
import { formatRelative } from '../lib/format'
import { useNow } from '../lib/useNow'
import { srsStageName, type MistakeSummary } from '../stats/activity'
import { useSubjectDetails } from '../stats/hooks'

const COLLAPSED_COUNT = 12

const TYPE_LABELS: Record<string, string> = {
  radical: 'Radical',
  kanji: 'Kanji',
  vocabulary: 'Vocabulary',
  kana_vocabulary: 'Vocabulary',
}

function primaryMeaning(subject: Subject | undefined): string {
  return subject?.data.meanings.find((m) => m.primary)?.meaning ?? subject?.data.meanings[0]?.meaning ?? ''
}

function primaryReading(subject: Subject | undefined): string | undefined {
  const readings = subject?.data.readings
  return readings?.find((r) => r.primary)?.reading ?? readings?.[0]?.reading
}

export function MistakeList({ mistakes }: { mistakes: MistakeSummary[] }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? mistakes : mistakes.slice(0, COLLAPSED_COUNT)
  const details = useSubjectDetails(visible.map((m) => m.subjectId))
  const now = useNow()

  return (
    <section className="card">
      <div className="section-head">
        <h2>Mistakes in the last two weeks</h2>
        <span className="muted">{mistakes.length.toLocaleString()} items</span>
      </div>

      {mistakes.length === 0 ? (
        <p className="muted">No mistakes logged in the last two weeks. 素晴らしい!</p>
      ) : (
        <>
          <ul className="mistake-list">
            {visible.map((m) => {
              const subject = details?.subjectById.get(m.subjectId)
              const assignment = details?.assignmentBySubject.get(m.subjectId)
              const reading = primaryReading(subject)
              const characters = subject?.data.characters ?? subject?.data.slug ?? '…'
              return (
                <li key={m.subjectId}>
                  <a
                    className="mistake-row"
                    href={subject?.data.document_url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${characters}, ${TYPE_LABELS[m.subjectType]}, ${primaryMeaning(subject)}. Open on WaniKani`}
                  >
                    <span className="subject-chip" data-type={m.subjectType} lang="ja">
                      {characters}
                    </span>
                    <span className="mistake-main">
                      <span className="mistake-meaning">{primaryMeaning(subject)}</span>
                      <span className="muted" lang="ja">
                        {reading ?? TYPE_LABELS[m.subjectType]}
                      </span>
                    </span>
                    <span className="mistake-tags">
                      {m.meaning && <span className="tag">Meaning</span>}
                      {m.reading && <span className="tag">Reading</span>}
                    </span>
                    <span className="mistake-meta">
                      <span>
                        Missed {m.reviewsMissed}×{m.estimated ? ' *' : ''}
                      </span>
                      <span className="muted">
                        {formatRelative(m.lastMissedAt, now)} · {srsStageName(assignment?.data.srs_stage)}
                      </span>
                    </span>
                  </a>
                </li>
              )
            })}
          </ul>
          {mistakes.length > COLLAPSED_COUNT && (
            <button type="button" className="button ghost" onClick={() => setExpanded((e) => !e)}>
              {expanded ? 'Show fewer' : `Show all ${mistakes.length.toLocaleString()}`}
            </button>
          )}
          {mistakes.some((m) => m.estimated) && (
            <p className="fine-print">* Includes reconstructed reviews, so the real count may be higher.</p>
          )}
        </>
      )}
    </section>
  )
}
