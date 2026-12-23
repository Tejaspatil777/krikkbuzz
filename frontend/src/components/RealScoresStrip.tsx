'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ChevronRight, Globe, RefreshCw } from 'lucide-react'
import { ApiClientError, getExternalLiveScores } from '@/lib/api'
import type { LiveExternalMatchesResponse } from '@/lib/types'
import { HorizontalSlider } from './HorizontalSlider'

const REFRESH_INTERVAL_MS = 30_000

export function RealScoresStrip() {
  const [data, setData] = useState<LiveExternalMatchesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getExternalLiveScores()
      setData(res)
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load Sportmonks scores.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    const timer = setInterval(() => {
      void load()
    }, REFRESH_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [load])

  if (!loading && !error && data && !data.configured) {
    return (
      <section
        aria-label="Real cricket scores"
        className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-kb-border bg-kb-card px-3 py-2 text-xs text-kb-muted"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 shrink-0 text-kb-primary" aria-hidden="true" />
          <span className="truncate">
            Real scores: add{' '}
            <code className="rounded bg-kb-surface px-1 py-0.5 font-mono text-[11px] text-kb-text">
              SPORTMONKS_API_KEY
            </code>{' '}
            in{' '}
            <code className="rounded bg-kb-surface px-1 py-0.5 font-mono text-[11px] text-kb-text">
              backend/.env
            </code>
          </span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-kb-border bg-kb-surface px-2.5 text-[11px] font-semibold text-kb-text hover:opacity-90"
        >
          <RefreshCw className="h-3 w-3" aria-hidden="true" />
          Check
        </button>
      </section>
    )
  }

  return (
    <section
      aria-labelledby="real-scores-heading"
      className="mb-3 rounded-xl border border-kb-border bg-kb-card p-3 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 shrink-0 text-kb-primary" aria-hidden="true" />
          <h2
            id="real-scores-heading"
            className="truncate text-xs font-bold uppercase tracking-wide text-kb-text"
          >
            Real Cricket Scores
          </h2>
          {data?.source === 'livescores' ? (
            <span className="shrink-0 rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
              Live
            </span>
          ) : data?.source === 'fixtures' ? (
            <span className="shrink-0 rounded-full bg-kb-surface px-1.5 py-0.5 text-[10px] font-bold uppercase text-kb-primary">
              Recent
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-md border border-kb-border bg-kb-surface px-2.5 text-[11px] font-semibold text-kb-text hover:opacity-90 disabled:opacity-60"
          aria-label="Refresh real cricket scores"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error || data?.error ? (
        <div
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error ?? data?.error}</span>
        </div>
      ) : null}

      {loading && !data ? (
        <div className="mt-2 flex gap-2 overflow-hidden" role="status" aria-label="Loading real scores">
          <div className="h-24 w-60 shrink-0 animate-pulse rounded-lg bg-kb-surface" />
          <div className="h-24 w-60 shrink-0 animate-pulse rounded-lg bg-kb-surface" />
        </div>
      ) : data && data.matches.length === 0 && !data.error ? (
        <p className="mt-2 text-xs text-kb-muted">
          No live or recent matches returned by Sportmonks right now.
        </p>
      ) : data && data.matches.length > 0 ? (
        <div className="mt-2">
          <HorizontalSlider ariaLabel="Real cricket scores slider" alwaysSlider>
            {data.matches.map((m) => (
              <Link
                key={m.id}
                href={`/match?id=${m.id}`}
                className="block w-[252px] shrink-0 snap-start rounded-lg border border-kb-border bg-kb-surface/50 p-2.5 transition-colors hover:border-kb-primary hover:bg-kb-surface"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-[10px] font-bold uppercase tracking-wide text-kb-muted">
                    {m.league}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {m.isIndiaRelated ? (
                      <span className="rounded bg-[#1677C8]/15 px-1 py-0.5 text-[9px] font-bold uppercase text-kb-primary">
                        IND
                      </span>
                    ) : null}
                    {m.live ? (
                      <span className="rounded bg-red-600 px-1 py-0.5 text-[9px] font-bold uppercase text-white">
                        Live
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-1.5 space-y-1 text-xs">
                  {[m.localTeam, m.visitorTeam].map((team, idx) => {
                    const teamScores = m.scores.filter((s) => s.teamId === team.id)
                    return (
                      <div
                        key={`${m.id}-${idx}-${team.id || team.code}`}
                        className="flex items-baseline justify-between gap-2"
                      >
                        <span className="truncate font-semibold text-kb-text">
                          {team.code || team.name}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-kb-text">
                          {teamScores.length > 0
                            ? teamScores
                                .map((s) => `${s.score}/${s.wickets} (${s.overs})`)
                                .join(' · ')
                            : '—'}
                        </span>
                      </div>
                    )
                  })}
                </div>

                <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] font-medium text-kb-primary">
                  <span className="truncate">{m.note || m.status}</span>
                  <ChevronRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </div>
              </Link>
            ))}
          </HorizontalSlider>
        </div>
      ) : null}
    </section>
  )
}
