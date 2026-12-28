'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  Clock,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { ApiClientError, getCricketSeries, getCricketUpcoming } from '@/lib/api'
import { formatCountdown, formatIstDate, formatIstDateTime } from '@/lib/cricket-format'
import type { LeagueDto, RealFixtureSummaryDto } from '@/lib/types'
import { MatchSection, TeamLogo, UpcomingMatchCard } from './MatchCards'
import { PageHero } from './PageHero'

const WINDOW_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'today', label: 'Today' },
  { value: 'tomorrow', label: 'Tomorrow' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
] as const

const FORMAT_OPTIONS = ['All', 'IPL', 'T20I', 'T20', 'ODI', 'Test'] as const

export function UpcomingView() {
  const [matches, setMatches] = useState<RealFixtureSummaryDto[]>([])
  const [leagues, setLeagues] = useState<LeagueDto[]>([])
  const [windowFilter, setWindowFilter] = useState<string>('')
  const [leagueId, setLeagueId] = useState<string>('')
  const [format, setFormat] = useState<string>('All')
  const [searchText, setSearchText] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    void getCricketSeries()
      .then((res) => setLeagues(res.series))
      .catch(() => {})
    const tick = setInterval(() => setNowMs(Date.now()), 60_000)
    return () => clearInterval(tick)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getCricketUpcoming({
        window: windowFilter || undefined,
        leagueId: leagueId ? Number(leagueId) : undefined,
        format: format !== 'All' ? format : undefined,
        limit: 40,
      })
      setMatches(res.matches)
      setUpdatedAt(res.updatedAt)
      if (res.error) setError(res.error)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load upcoming fixtures.')
    } finally {
      setLoading(false)
    }
  }, [windowFilter, leagueId, format])

  useEffect(() => {
    void load()
  }, [load])

  const filteredMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    if (!q) return matches
    return matches.filter((m) =>
      `${m.localTeam.name} ${m.visitorTeam.name} ${m.localTeam.code} ${m.visitorTeam.code} ${m.venue ?? ''} ${m.league}`
        .toLowerCase()
        .includes(q),
    )
  }, [matches, searchText])

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, RealFixtureSummaryDto[]>()
    for (const m of filteredMatches) {
      const key = formatIstDate(m.startingAt)
      const list = groups.get(key)
      if (list) list.push(m)
      else groups.set(key, [m])
    }
    return Array.from(groups.entries())
  }, [filteredMatches])

  const nextMatch = filteredMatches[0] ?? null
  const nextCountdown = nextMatch ? formatCountdown(nextMatch.startingAt, nowMs) : null
  const hasFilters = Boolean(windowFilter || leagueId || format !== 'All' || searchText.trim())

  const clearFilters = () => {
    setWindowFilter('')
    setLeagueId('')
    setFormat('All')
    setSearchText('')
  }

  return (
    <main
      id="main-content"
      className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-4 sm:py-5"
    >
      <PageHero
        eyebrow="Match Schedule · IST"
        eyebrowIcon={<Calendar className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />}
        title="Upcoming Fixtures"
        subtitle="Verified upcoming matches with live countdowns and start times in Asia/Kolkata (IST)."
        actions={
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            aria-label="Refresh upcoming fixtures"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#0b2545] shadow-sm transition hover:bg-sky-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
        stats={[
          { label: 'Scheduled', value: loading ? '—' : `${filteredMatches.length}` },
          { label: 'Next Start', value: nextCountdown ?? '—' },
          { label: 'Time Zone', value: updatedAt ? 'IST (UTC+5:30)' : 'IST' },
        ]}
      />

      {/* Interactive next-match spotlight (only when multiple matches are listed so a single match isn't duplicated) */}
      {!loading && nextMatch && filteredMatches.length > 1 && !hasFilters ? (
        <section
          aria-label="Next scheduled match spotlight"
          className="flex flex-col gap-3.5 rounded-2xl border border-kb-border bg-kb-card p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                <Clock className="h-3 w-3" aria-hidden="true" />
                Up Next{nextCountdown ? ` · ${nextCountdown}` : ''}
              </span>
              <span className="text-[11px] font-semibold text-kb-muted">
                {nextMatch.league}
                {nextMatch.round ? ` · ${nextMatch.round}` : ''}
              </span>
            </div>

            <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-kb-text sm:text-base">
                <TeamLogo
                  name={nextMatch.localTeam.name}
                  code={nextMatch.localTeam.code}
                  imagePath={nextMatch.localTeam.imagePath}
                />
                {nextMatch.localTeam.name}
              </span>
              <span className="rounded bg-kb-surface px-1.5 py-0.5 text-[10px] font-bold uppercase text-kb-muted">
                vs
              </span>
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-kb-text sm:text-base">
                <TeamLogo
                  name={nextMatch.visitorTeam.name}
                  code={nextMatch.visitorTeam.code}
                  imagePath={nextMatch.visitorTeam.imagePath}
                />
                {nextMatch.visitorTeam.name}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-kb-muted">
              <span className="inline-flex items-center gap-1 font-semibold text-kb-text">
                <Calendar className="h-3.5 w-3.5 text-kb-primary" aria-hidden="true" />
                {formatIstDateTime(nextMatch.startingAt)}
              </span>
              {nextMatch.venue ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-kb-primary" aria-hidden="true" />
                  {nextMatch.venue}
                </span>
              ) : null}
            </div>
          </div>

          <Link
            href={`/match?id=${nextMatch.id}`}
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#1677C8] px-4 text-xs font-bold whitespace-nowrap text-white shadow-xs transition hover:bg-[#125F9E]"
          >
            Match Preview
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      ) : null}

      {/* Interactive filters */}
      <section
        aria-label="Filter upcoming fixtures"
        className="space-y-3 rounded-2xl border border-kb-border bg-kb-card p-3.5 shadow-2xs sm:p-4"
      >
        <div
          className="no-scrollbar flex snap-x gap-1.5 overflow-x-auto pb-0.5 touch-pan-x sm:flex-wrap sm:overflow-visible"
          role="group"
          aria-label="Date window filter"
        >
          {WINDOW_OPTIONS.map((opt) => {
            const active = windowFilter === opt.value
            return (
              <button
                key={opt.label}
                type="button"
                aria-pressed={active}
                onClick={() => setWindowFilter(opt.value)}
                className={`min-h-[36px] shrink-0 snap-start rounded-full px-3.5 text-xs font-bold transition-all ${
                  active
                    ? 'bg-[#1677C8] text-white shadow-xs'
                    : 'border border-kb-border bg-kb-surface/60 text-kb-text hover:border-kb-primary/50 hover:bg-kb-surface'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-3">
          <div>
            <label
              htmlFor="upcoming-search"
              className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
            >
              Quick Search
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-kb-muted"
                aria-hidden="true"
              />
              <input
                id="upcoming-search"
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Team or venue…"
                className="min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg pr-9 pl-9 text-sm text-kb-text placeholder:text-kb-muted transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
              />
              {searchText ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchText('')}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-kb-muted hover:bg-kb-surface hover:text-kb-text"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="upcoming-league"
              className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
            >
              Tournament
            </label>
            <select
              id="upcoming-league"
              value={leagueId}
              onChange={(e) => setLeagueId(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg px-3 text-sm text-kb-text transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
            >
              <option value="">All leagues</option>
              {leagues.map((l) => (
                <option key={l.id} value={String(l.id)}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label
              htmlFor="upcoming-format"
              className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
            >
              Format
            </label>
            <select
              id="upcoming-format"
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

        {hasFilters ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-kb-border/70 pt-2.5 text-xs">
            <span className="text-kb-muted">
              Showing {filteredMatches.length} matching fixture{filteredMatches.length === 1 ? '' : 's'}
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
        id="upcoming-list-heading"
        title={`Scheduled Matches (${filteredMatches.length})`}
        subtitle="Grouped chronologically in IST (Asia/Kolkata)"
        loading={loading}
        error={error}
        onRetry={() => void load()}
        emptyTitle={
          format === 'IPL'
            ? 'IPL is not included in your current Sportmonks plan'
            : 'No upcoming matches for this filter'
        }
        emptyDescription={
          format === 'IPL'
            ? 'Sportmonks returned "This league is not accessible from your subscription" for IPL (#1). Real IPL fixtures will appear automatically once enabled.'
            : 'Try switching to All or This Month to view more scheduled fixtures.'
        }
        emptyAction={
          hasFilters ? (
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
        {groupedByDate.length > 0 ? (
          <div className="space-y-5">
            {groupedByDate.map(([dateLabel, dayMatches]) => (
              <section key={dateLabel} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="inline-flex items-center gap-1.5 rounded-full bg-kb-surface px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-kb-primary ring-1 ring-kb-border/80">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    {dateLabel}
                  </h3>
                  <span className="text-[11px] font-semibold text-kb-muted">
                    {dayMatches.length} {dayMatches.length === 1 ? 'match' : 'matches'}
                  </span>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {dayMatches.map((m) => (
                    <UpcomingMatchCard key={m.id} match={m} nowMs={nowMs} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : null}
      </MatchSection>
    </main>
  )
}
