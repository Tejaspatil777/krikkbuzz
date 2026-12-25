'use client'

import { AlertCircle, RefreshCw, Sparkles } from 'lucide-react'
import { getBallBadge } from '@/lib/format'
import type { SummaryMessage } from '@/lib/useMatchSocket'
import type { BallDto } from '@/lib/types'

interface BallFeedProps {
  balls: BallDto[]
  summary: SummaryMessage | null
  isLoading: boolean
  error: string | null
  onRetry: () => void
}

export function BallFeed({ balls, summary, isLoading, error, onRetry }: BallFeedProps) {
  return (
    <section id="panel-live" aria-labelledby="live-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="live-heading" className="text-sm font-bold uppercase tracking-wide text-kb-text">
          Live Commentary
        </h2>
        <span className="text-xs font-medium text-kb-muted tabular-nums">
          {balls.length > 0 ? `Last ${balls.length} balls` : 'Ball-by-ball'}
        </span>
      </div>

      {/* Optional innings summary banner from WebSocket */}
      {summary ? (
        <article
          className="rounded-xl border border-kb-border bg-kb-surface p-3.5 shadow-xs"
          aria-label={`Innings ${summary.innings} summary`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-kb-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Innings {summary.innings} Summary
          </div>
          <p className="mt-1.5 text-sm text-kb-text">{summary.text}</p>
          {summary.highlights.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs font-medium text-kb-muted">
              {summary.highlights.map((item, idx) => (
                <li key={`${summary.cycle}-${summary.innings}-${idx}`}>{item}</li>
              ))}
            </ul>
          ) : null}
        </article>
      ) : null}

      {/* Error state */}
      {error ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md border border-red-300 bg-white px-2.5 text-xs font-semibold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      {/* Loading state */}
      {isLoading && balls.length === 0 ? (
        <div className="space-y-2.5" role="status" aria-label="Loading ball feed">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="flex items-start gap-3 rounded-xl border border-kb-border bg-kb-card p-3.5"
            >
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-kb-surface" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-2/5 animate-pulse rounded bg-kb-surface" />
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-kb-surface/60" />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {/* Empty state */}
      {!isLoading && !error && balls.length === 0 ? (
        <div className="rounded-xl border border-dashed border-kb-border bg-kb-card p-6 text-center">
          <p className="text-sm font-semibold text-kb-text">No deliveries yet</p>
          <p className="mt-1 text-xs text-kb-muted">
            Waiting for the next live ball from the match feed.
          </p>
        </div>
      ) : null}

      {/* Compact scrollable feed card */}
      {balls.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
          <ol
            className="max-h-[380px] divide-y divide-kb-border/60 overflow-y-auto overscroll-contain md:max-h-[480px]"
            aria-label="Ball by ball feed"
          >
            {balls.map((ball, index) => {
              const badge = getBallBadge(ball)
              const overLabel = `${ball.over}.${ball.ball}`
              const prev = balls[index - 1]
              const showOverBreak =
                prev !== undefined && (prev.over !== ball.over || prev.innings !== ball.innings)
              const isBoundaryOrWicket =
                Boolean(ball.wicket) ||
                (ball.extraType === null && (ball.runs === 4 || ball.runs === 6))

              return (
                <li
                  key={ball.seq}
                  data-seq={ball.seq}
                  className={isBoundaryOrWicket ? 'bg-kb-surface/40' : undefined}
                >
                  {showOverBreak ? (
                    <div className="flex items-center justify-between border-y border-kb-border bg-kb-surface px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-kb-muted">
                      <span>End of Over {ball.over}</span>
                      <span className="tabular-nums text-kb-text">
                        {ball.score.runs}/{ball.score.wickets} ({ball.score.overs})
                      </span>
                    </div>
                  ) : null}

                  <div className="flex items-start gap-2.5 px-3 py-2">
                    {/* Compact over.ball & outcome pill */}
                    <div className="flex w-9 shrink-0 flex-col items-center gap-0.5 pt-0.5">
                      <span className="text-[10px] font-semibold tabular-nums text-kb-muted">
                        {overLabel}
                      </span>
                      <span
                        className={`inline-flex h-6 min-w-[26px] items-center justify-center rounded-md border px-1 text-[11px] font-extrabold tabular-nums ${badge.className}`}
                        aria-label={badge.srLabel}
                      >
                        {badge.label}
                      </span>
                    </div>

                    {/* Compact ball details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="min-w-0 truncate text-xs font-semibold text-kb-text">
                          {ball.bowler} to {ball.batter}
                          {ball.wicket ? (
                            <span className="ml-1.5 text-[10px] font-bold uppercase text-red-600 dark:text-red-400">
                              OUT ({ball.wicket})
                            </span>
                          ) : null}
                        </p>
                        <span className="shrink-0 text-[10px] font-semibold tabular-nums text-kb-muted">
                          {ball.score.runs}/{ball.score.wickets}
                        </span>
                      </div>

                      <p className="mt-0.5 text-[13px] leading-snug text-kb-text/85">
                        {ball.commentary ??
                          (ball.extraType
                            ? badge.srLabel
                            : ball.runs === 0
                              ? 'No run.'
                              : `${ball.runs} run${ball.runs === 1 ? '' : 's'}.`)}
                      </p>
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        </div>
      ) : null}
    </section>
  )
}
