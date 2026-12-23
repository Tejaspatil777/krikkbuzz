'use client'

import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Search } from 'lucide-react'
import { ApiClientError, getCricketResults, getCricketSeries } from '@/lib/api'
import { formatIstDateTime } from '@/lib/cricket-format'
import type { LeagueDto, RealFixtureSummaryDto } from '@/lib/types'
import { MatchSection, ResultMatchCard } from './MatchCards'

const FORMAT_OPTIONS = ['All', 'IPL', 'T20I', 'T20', 'ODI', 'Test'] as const

export function ResultsView() {
  const [matches, setMatches] = useState<RealFixtureSummaryDto[]>([])
  const [leagues, setLeagues] = useState<LeagueDto[]>([])
  const [leagueId, setLeagueId] = useState<string>('')
  const [format, setFormat] = useState<string>('All')
  const [query, setQuery] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)

  useEffect(() => {
    void getCricketSeries()
      .then((res) => setLeagues(res.series))
      .catch(() => {})
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getCricketResults({
        leagueId: leagueId ? Number(leagueId) : undefined,
        format: format !== 'All' ? format : undefined,
        q: query.trim() || undefined,
        limit: 40,
      })
      setMatches(res.matches)
      setUpdatedAt(res.updatedAt)
      if (res.error) setError(res.error)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load match results.')
    } finally {
      setLoading(false)
    }
  }, [leagueId, format, query])

  useEffect(() => {
    const timer = setTimeout(() => {
      void load()
    }, query ? 220 : 0)
    return () => clearTimeout(timer)
  }, [load, query])

  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-5 sm:px-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-kb-text">Match Results</h1>
          <p className="mt-1 text-sm text-kb-muted">
            Completed fixtures and official results from Sportmonks.
            {updatedAt ? ` · Updated ${formatIstDateTime(updatedAt)}` : ''}
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-kb-border bg-kb-card px-3.5 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-kb-border bg-kb-surface/60 p-3.5 sm:grid-cols-3">
        <div>
          <label htmlFor="results-search" className="block text-[11px] font-bold uppercase tracking-wide text-kb-muted">
            Team / Venue / Note
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-kb-muted"
              aria-hidden="true"
            />
            <input
              id="results-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. India, Sri Lanka…"
              className="min-h-[42px] w-full rounded-lg border border-kb-border bg-kb-card pr-3 pl-8 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="results-league" className="block text-[11px] font-bold uppercase tracking-wide text-kb-muted">
            Tournament
          </label>
          <select
            id="results-league"
            value={leagueId}
            onChange={(e) => setLeagueId(e.target.value)}
            className="mt-1 min-h-[42px] w-full rounded-lg border border-kb-border bg-kb-card px-3 text-sm text-kb-text focus:border-kb-primary focus:outline-none"
          >
            <option value="">All tournaments</option>
            {leagues.map((l) => (
              <option key={l.id} value={String(l.id)}>
                {l.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="results-format" className="block text-[11px] font-bold uppercase tracking-wide text-kb-muted">
            Format
          </label>
          <select
            id="results-format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="mt-1 min-h-[42px] w-full rounded-lg border border-kb-border bg-kb-card px-3 text-sm text-kb-text focus:border-kb-primary focus:outline-none"
          >
            {FORMAT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt === 'All' ? 'All formats' : opt}
              </option>
            ))}
          </select>
        </div>
      </div>

      <MatchSection
        id="results-list-heading"
        title={`Completed Matches (${matches.length})`}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        emptyTitle={
          format === 'IPL'
            ? 'IPL is not included in your current Sportmonks plan'
            : 'No matching results found'
        }
        emptyDescription={
          format === 'IPL'
            ? 'Sportmonks returned "This league is not accessible from your subscription" for IPL (#1). Real IPL results will appear automatically once enabled.'
            : 'Try clearing filters or selecting a different tournament or format.'
        }
      >
        {matches.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {matches.map((m) => (
              <ResultMatchCard key={m.id} match={m} />
            ))}
          </div>
        ) : null}
      </MatchSection>
    </main>
  )
}
