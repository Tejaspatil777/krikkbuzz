'use client'

import type { CommentaryBallDto } from '@/lib/types'

function ballChip(ball: CommentaryBallDto): { label: string; className: string } {
  if (ball.wicket) return { label: 'W', className: 'bg-red-600 text-white border-red-700' }
  if (ball.extraType === 'wide') {
    return { label: 'WD', className: 'bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-950/60 dark:text-amber-200' }
  }
  if (ball.extraType === 'noball') {
    return { label: 'NB', className: 'bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-950/60 dark:text-amber-200' }
  }
  if (ball.extraType === 'bye') {
    return { label: `B${ball.extras}`, className: 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200' }
  }
  if (ball.extraType === 'legbye') {
    return { label: `LB${ball.extras}`, className: 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200' }
  }
  if (ball.runs === 6) return { label: '6', className: 'bg-[#1677C8] text-white border-[#125F9E]' }
  if (ball.runs === 4) return { label: '4', className: 'bg-sky-100 text-[#125F9E] border-sky-400 dark:bg-sky-950/60 dark:text-sky-200' }
  if (ball.runs === 0) return { label: '•', className: 'bg-kb-surface text-kb-muted border-kb-border' }
  return { label: String(ball.runs), className: 'bg-kb-card text-kb-text border-kb-border' }
}

/**
 * Intentionally compact scrollable ball-by-ball panel (never full-screen)
 * so the scoreboard and innings scorecards remain the primary focus.
 */
export function CompactCommentary({
  balls,
  live,
}: {
  balls: CommentaryBallDto[]
  live: boolean
}) {
  return (
    <aside
      aria-labelledby="compact-commentary-heading"
      className="flex flex-col overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 border-b border-kb-border bg-kb-surface px-3.5 py-2.5">
        <h2
          id="compact-commentary-heading"
          className="text-xs font-extrabold uppercase tracking-wider text-kb-text"
        >
          Ball-by-Ball
        </h2>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-kb-muted">
          {live ? (
            <>
              <span className="h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />
              Live updates
            </>
          ) : (
            `${balls.length} balls`
          )}
        </span>
      </div>

      {balls.length === 0 ? (
        <div className="p-5 text-center">
          <p className="text-xs font-semibold text-kb-text">
            Live commentary is currently unavailable.
          </p>
          <p className="mt-1 text-[11px] text-kb-muted">
            No ball-by-ball data has been published by Sportmonks for this fixture.
          </p>
        </div>
      ) : (
        <ol className="max-h-[420px] divide-y divide-kb-border overflow-y-auto px-3 py-1">
          {balls.map((b, idx) => {
            const prev = balls[idx - 1]
            const showOverHeader =
              !prev || prev.scoreboard !== b.scoreboard || prev.over !== b.over
            const chip = ballChip(b)
            return (
              <li key={`${b.id}-${idx}`} className="py-2">
                {showOverHeader ? (
                  <p className="mb-1.5 rounded bg-kb-surface/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-kb-primary">
                    Inn {b.innings} · Over {b.over}
                    {b.teamCode ? ` · ${b.teamCode}` : ''}
                  </p>
                ) : null}
                <div className="flex items-start gap-2.5">
                  <div className="flex w-9 shrink-0 flex-col items-center gap-0.5">
                    <span className="text-[10px] font-bold tabular-nums text-kb-muted">
                      {b.over - 1}.{b.ball}
                    </span>
                    <span
                      className={`inline-flex h-6 min-w-[26px] items-center justify-center rounded-full border px-1 text-[10px] font-extrabold tabular-nums ${chip.className}`}
                    >
                      {chip.label}
                    </span>
                  </div>
                  <p className="min-w-0 flex-1 text-xs leading-snug text-kb-text">{b.text}</p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </aside>
  )
}
