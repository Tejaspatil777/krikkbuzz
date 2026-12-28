'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { ApiClientError, getCricketResults, getCricketSeries } from '@/lib/api'
import { formatIstDate, formatIstDateTime } from '@/lib/cricket-format'
import type { LeagueDto, RealFixtureSummaryDto } from '@/lib/types'
import { MatchSection, ResultMatchCard, TeamLogo } from './MatchCards'
import { PageHero } from './PageHero'

const FORMAT_OPTIONS = ['All', 'IPL', 'T20I', 'T20', 'ODI', 'Test'] as const

function teamScore(match: RealFixtureSummaryDto, teamId: number): string {
  const innings = match.scores.filter((s) => s.teamId === teamId)
  if (innings.length === 0) return '—'
  return innings.map((s) => `${s.score}/${s.wickets} (${s.overs})`).join(' & ')
}

export function ResultsView() {
  const [matches, setMatches] = useState<RealFixtureSummaryDto[]>([])
  const [leagues, setLeagues] = useState<LeagueDto[]>([])
  const [leagueId, setLeagueId] = useState<string>('')
  const [format, setFormat] = useState<string>('All')
  const [query, setQuery] = useState<string>('')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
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
    const timer = setTimeout(
      () => {
        void load()
      },
      query ? 220 : 0,
    )
    return () => clearTimeout(timer)
  }, [load, query])

  const hasActiveFilters = Boolean(query.trim() || leagueId || format !== 'All')
  const clearFilters = () => {
    setQuery('')
    setLeagueId('')
    setFormat('All')
  }

  return (
    <main
      id="main-content"
      className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-4 sm:py-5"
    >
      <PageHero
        eyebrow="Official Results Archive"
        eyebrowIcon={<CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />}
        title="Match Results"
        subtitle="Completed fixtures, final scores, and verified match outcomes powered by Sportmonks."
        actions={
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#0b2545] shadow-sm transition hover:bg-sky-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        }
        stats={[
          { label: 'Matches', value: loading ? '—' : `${matches.length}` },
          { label: 'Tournaments', value: leagues.length > 0 ? `${leagues.length}` : '—' },
          { label: 'Updated', value: updatedAt ? formatIstDateTime(updatedAt).replace(' IST', '') : '—' },
        ]}
      />

      {/* Interactive Filters & View Switcher */}
      <section
        aria-label="Filter results"
        className="space-y-3 rounded-2xl border border-kb-border bg-kb-card p-3.5 shadow-2xs sm:p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* One-tap format pills */}
          <div
            className="no-scrollbar flex snap-x gap-1.5 overflow-x-auto pb-0.5 touch-pan-x sm:flex-wrap sm:overflow-visible"
            role="group"
            aria-label="Quick format filter"
          >
            {FORMAT_OPTIONS.map((opt) => {
              const active = format === opt
              return (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFormat(opt)}
                  className={`min-h-[34px] shrink-0 snap-start rounded-full px-3 text-xs font-bold transition-all ${
                    active
                      ? 'bg-[#1677C8] text-white shadow-xs'
                      : 'border border-kb-border bg-kb-surface/60 text-kb-text hover:border-kb-primary/50 hover:bg-kb-surface'
                  }`}
                >
                  {opt === 'All' ? 'All Formats' : opt}
                </button>
              )
            })}
          </div>

          {/* Grid / Compact List view toggle */}
          <div
            role="group"
            aria-label="Layout view"
            className="inline-flex shrink-0 rounded-xl border border-kb-border bg-kb-surface/60 p-0.5"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'grid'}
              aria-label="Grid view"
              onClick={() => setViewMode('grid')}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition ${
                viewMode === 'grid'
                  ? 'bg-kb-card text-kb-primary shadow-2xs'
                  : 'text-kb-muted hover:text-kb-text'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Cards</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              aria-label="Compact list view"
              onClick={() => setViewMode('list')}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs font-bold transition ${
                viewMode === 'list'
                  ? 'bg-kb-card text-kb-primary shadow-2xs'
                  : 'text-kb-muted hover:text-kb-text'
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">List</span>
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="results-search"
              className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
            >
              Team / Venue / Note
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-kb-muted"
                aria-hidden="true"
              />
              <input
                id="results-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. India, Sri Lanka…"
                className="min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg pr-9 pl-9 text-sm text-kb-text placeholder:text-kb-muted transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-kb-muted hover:bg-kb-surface hover:text-kb-text"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div>
            <label
              htmlFor="results-league"
              className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
            >
              Tournament
            </label>
            <select
              id="results-league"
              value={leagueId}
              onChange={(e) => setLeagueId(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg px-3 text-sm text-kb-text transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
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
            <label
              htmlFor="results-format"
              className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
            >
              Format
            </label>
            <select
              id="results-format"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg px-3 text-sm text-kb-text transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
            >
              {FORMAT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === 'All' ? 'All formats' : opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasActiveFilters ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-kb-border/70 pt-2.5 text-xs">
            <span className="text-kb-muted">
              Showing filtered results ({matches.length})
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-full bg-kb-surface px-2.5 py-1 text-xs font-bold text-kb-primary hover:bg-kb-border/50"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Clear filters
            </button>
          </div>
        ) : null}
      </section>

      <MatchSection
        id="results-list-heading"
        title={`Completed Matches (${matches.length})`}
        subtitle="Click any fixture to open its full batting & bowling scorecard"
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
        emptyAction={
          hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1677C8] px-4 text-xs font-bold text-white hover:bg-[#125F9E]"
            >
              Clear Filters
            </button>
          ) : null
        }
      >
        {matches.length > 0 ? (
          viewMode === 'grid' ? (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {matches.map((m) => (
                <ResultMatchCard key={m.id} match={m} />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-kb-border overflow-hidden rounded-2xl border border-kb-border bg-kb-card shadow-xs">
              {matches.map((m) => (
                <Link
                  key={m.id}
                  href={`/match?id=${m.id}`}
                  className="group flex flex-col gap-2 px-4 py-3.5 transition-colors hover:bg-kb-surface/50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] text-kb-muted">
                      <span className="font-bold uppercase tracking-wider">{m.league}</span>
                      <span>·</span>
                      <span>{formatIstDate(m.startingAt)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      {[m.localTeam, m.visitorTeam].map((team) => {
                        const isWinner = m.winnerTeamId !== null && m.winnerTeamId === team.id
                        return (
                          <span key={team.id} className="inline-flex items-center gap-1.5">
                            <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                            <span className={isWinner ? 'font-extrabold text-kb-text' : 'font-medium text-kb-muted'}>
                              {team.code || team.name}
                            </span>
                            <span className={`tabular-nums ${isWinner ? 'font-extrabold text-kb-text' : 'text-kb-muted'}`}>
                              {teamScore(m, team.id)}
                            </span>
                          </span>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <span className="text-xs font-semibold text-kb-primary">
                      {m.note || m.status}
                    </span>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-kb-primary transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              ))}
            </div>
          )
        ) : null}
      </MatchSection>
    </main>
  )
}
