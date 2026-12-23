'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, RefreshCw } from 'lucide-react'
import { ApiClientError, getCricketSeries, getCricketUpcoming } from '@/lib/api'
import { formatIstDate, formatIstDateTime } from '@/lib/cricket-format'
import type { LeagueDto, RealFixtureSummaryDto } from '@/lib/types'
import { MatchSection, UpcomingMatchCard } from './MatchCards'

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

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, RealFixtureSummaryDto[]>()
    for (const m of matches) {
      const key = formatIstDate(m.startingAt)
      const list = groups.get(key)
      if (list) list.push(m)
      else groups.set(key, [m])
    }
    return Array.from(groups.entries())
  }, [matches])

  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-extrabold tracking-tight text-kb-text sm:text-2xl">
            Upcoming Fixtures
          </h1>
          <p className="mt-0.5 text-xs text-kb-muted sm:text-sm">
            Start times in IST (Asia/Kolkata)
            {updatedAt ? ` · ${formatIstDateTime(updatedAt)}` : ''}
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          aria-label="Refresh upcoming fixtures"
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Compact mobile-first filters */}
      <div className="space-y-2.5 rounded-2xl border border-kb-border bg-kb-surface/60 p-3">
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
                className={`min-h-[36px] shrink-0 snap-start rounded-full border px-3 text-xs font-bold transition-colors ${
                  active
                    ? 'border-[#1677C8] bg-[#1677C8] text-white'
                    : 'border-kb-border bg-kb-card text-kb-text hover:bg-kb-surface'
                }`}
              >
                {opt.label}
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0">
            <label
              htmlFor="upcoming-league"
              className="block text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]"
            >
              Tournament
            </label>
            <select
              id="upcoming-league"
              value={leagueId}
              onChange={(e) => setLeagueId(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-card px-2 text-xs text-kb-text focus:border-kb-primary focus:outline-none sm:px-3 sm:text-sm"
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
              className="block text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]"
            >
              Format
            </label>
            <select
              id="upcoming-format"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-card px-2 text-xs text-kb-text focus:border-kb-primary focus:outline-none sm:px-3 sm:text-sm"
            >
              {FORMAT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === 'All' ? 'All formats' : opt}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <MatchSection
        id="upcoming-list-heading"
        title={`Scheduled Matches (${matches.length})`}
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
      >
        {groupedByDate.length > 0 ? (
          <div className="space-y-4">
            {groupedByDate.map(([dateLabel, dayMatches]) => (
              <section key={dateLabel} className="space-y-2">
                <h3 className="inline-flex items-center gap-1.5 rounded-lg bg-kb-surface px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide text-kb-primary">
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  {dateLabel}
                </h3>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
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
