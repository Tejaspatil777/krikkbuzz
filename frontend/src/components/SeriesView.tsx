'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowUpDown, Check, RefreshCw, Trophy } from 'lucide-react'
import {
  ApiClientError,
  getCricketResults,
  getCricketSeries,
  getCricketStandings,
  getCricketUpcoming,
} from '@/lib/api'
import type { LeagueDto, RealFixtureSummaryDto, StandingEntryDto } from '@/lib/types'
import {
  IplAccessNoticeCard,
  ResultMatchCard,
  TeamLogo,
  UpcomingMatchCard,
  isIplLeague,
} from './MatchCards'
import { PageHero } from './PageHero'

type SeriesTab = 'standings' | 'results' | 'upcoming'
type SortKey = 'position' | 'points' | 'netRunRate' | 'won'

export function SeriesView({ initialSeasonId }: { initialSeasonId?: string | null }) {
  const [leagues, setLeagues] = useState<LeagueDto[]>([])
  const [selectedLeague, setSelectedLeague] = useState<LeagueDto | null>(null)
  const [standings, setStandings] = useState<StandingEntryDto[]>([])
  const [results, setResults] = useState<RealFixtureSummaryDto[]>([])
  const [upcoming, setUpcoming] = useState<RealFixtureSummaryDto[]>([])
  const [tab, setTab] = useState<SeriesTab>('standings')
  const [sortKey, setSortKey] = useState<SortKey>('position')
  const [sortDesc, setSortDesc] = useState(false)
  const [loadingLeagues, setLoadingLeagues] = useState(true)
  const [loadingDetails, setLoadingDetails] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 60_000)
    return () => clearInterval(tick)
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoadingLeagues(true)
    void getCricketSeries()
      .then((res) => {
        if (cancelled) return
        setLeagues(res.series)
        if (res.error) setError(res.error)
        if (res.series.length > 0) {
          const wanted = initialSeasonId
            ? res.series.find((l) => String(l.seasonId) === initialSeasonId)
            : undefined
          setSelectedLeague(wanted ?? res.series[0])
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiClientError ? err.message : 'Unable to load series.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLeagues(false)
      })
    return () => {
      cancelled = true
    }
  }, [initialSeasonId])

  const loadDetails = useCallback(async (league: LeagueDto) => {
    setLoadingDetails(true)
    setError(null)
    const [stRes, rRes, uRes] = await Promise.allSettled([
      league.seasonId
        ? getCricketStandings(league.seasonId)
        : Promise.resolve({ configured: true, standings: [] }),
      getCricketResults({ leagueId: league.id, limit: 9 }),
      getCricketUpcoming({ leagueId: league.id, limit: 9 }),
    ])

    if (stRes.status === 'fulfilled') {
      const unique = Array.from(
        new Map(stRes.value.standings.map((s) => [`${s.position}-${s.teamId}`, s])).values(),
      )
      setStandings(unique)
    } else {
      setStandings([])
    }
    setResults(rRes.status === 'fulfilled' ? rRes.value.matches : [])
    setUpcoming(uRes.status === 'fulfilled' ? uRes.value.matches : [])
    setSortKey('position')
    setSortDesc(false)
    setLoadingDetails(false)
  }, [])

  useEffect(() => {
    if (selectedLeague) {
      void loadDetails(selectedLeague)
    }
  }, [selectedLeague, loadDetails])

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDesc((d) => !d)
    } else {
      setSortKey(key)
      setSortDesc(key !== 'position')
    }
  }

  const sortedStandings = useMemo(() => {
    const copy = [...standings]
    copy.sort((a, b) => {
      const diff = a[sortKey] - b[sortKey]
      return sortDesc ? -diff : diff
    })
    return copy
  }, [standings, sortKey, sortDesc])

  const showQualificationZone = useMemo(
    () =>
      standings.length >= 6 &&
      new Set(standings.map((s) => s.position)).size === standings.length,
    [standings],
  )

  const sortedLeagues = useMemo(
    () =>
      [...leagues].sort((a, b) => {
        const aP = isIplLeague(a) ? 0 : a.type === 'league' ? 1 : 2
        const bP = isIplLeague(b) ? 0 : b.type === 'league' ? 1 : 2
        return aP - bP
      }),
    [leagues],
  )

  return (
    <main
      id="main-content"
      className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-4 sm:py-5"
    >
      <PageHero
        eyebrow="Competitions & Standings"
        eyebrowIcon={<Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />}
        title={selectedLeague ? selectedLeague.name : 'Series & Tournaments'}
        subtitle="Official points tables, recent results, and upcoming schedules by competition."
        actions={
          selectedLeague ? (
            <button
              type="button"
              disabled={loadingDetails}
              onClick={() => void loadDetails(selectedLeague)}
              aria-label="Refresh series"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#0b2545] shadow-sm transition hover:bg-sky-50 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingDetails ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Refresh</span>
            </button>
          ) : null
        }
        stats={[
          { label: 'Teams', value: loadingDetails ? '—' : `${standings.length}` },
          { label: 'Results', value: loadingDetails ? '—' : `${results.length}` },
          { label: 'Upcoming', value: loadingDetails ? '—' : `${upcoming.length}` },
        ]}
      />

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Selectable Series cards */}
      {loadingLeagues ? (
        <div className="grid gap-3 sm:grid-cols-3" role="status" aria-label="Loading series">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60"
            />
          ))}
        </div>
      ) : leagues.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-kb-border bg-kb-card p-6 text-center">
          <p className="text-sm font-bold text-kb-text">No series available</p>
          <p className="mt-1 text-xs text-kb-muted">
            Check SPORTMONKS_API_KEY in backend/.env.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {sortedLeagues.map((l) => {
              const active = selectedLeague?.id === l.id
              return (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedLeague(l)}
                  className={`group flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                    active
                      ? 'border-[#1677C8] bg-kb-surface shadow-sm ring-2 ring-[#1677C8]/20'
                      : 'border-kb-border bg-kb-card hover:-translate-y-0.5 hover:border-kb-primary/60 hover:shadow-xs'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {l.imagePath ? (
                      <img
                        src={l.imagePath}
                        alt={`${l.name} logo`}
                        width={40}
                        height={40}
                        loading="lazy"
                        className="h-10 w-10 shrink-0 rounded-xl border border-kb-border bg-white object-contain p-1"
                      />
                    ) : (
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-kb-surface text-kb-primary">
                        <Trophy className="h-5 w-5" aria-hidden="true" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-kb-text">{l.name}</p>
                        {isIplLeague(l) ? (
                          <span className="shrink-0 rounded-full bg-[#1677C8] px-2 py-0.5 text-[9px] font-extrabold uppercase text-white">
                            Featured
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-kb-muted">
                        {[l.code, l.type].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </div>
                  {active ? (
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1677C8] text-white">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  ) : null}
                </button>
              )
            })}
          </div>
          {!leagues.some(isIplLeague) ? <IplAccessNoticeCard compact /> : null}
        </div>
      )}

      {selectedLeague ? (
        <section className="space-y-4">
          {/* Segmented tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Series sections"
              className="grid w-full grid-cols-3 rounded-2xl border border-kb-border bg-kb-card p-1 shadow-2xs sm:inline-flex sm:w-auto"
            >
              {(
                [
                  { id: 'standings', label: 'Points Table' },
                  { id: 'results', label: `Results (${results.length})` },
                  { id: 'upcoming', label: `Upcoming (${upcoming.length})` },
                ] as const
              ).map((t) => {
                const active = tab === t.id
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(t.id)}
                    className={`min-h-[40px] rounded-xl px-3 text-xs font-bold transition-all sm:px-5 ${
                      active
                        ? 'bg-gradient-to-r from-[#0e5aa7] to-[#1677C8] text-white shadow-xs'
                        : 'text-kb-muted hover:text-kb-text'
                    }`}
                  >
                    {t.label}
                  </button>
                )
              })}
            </div>
            {tab === 'standings' && standings.length > 0 ? (
              <p className="text-[11px] font-medium text-kb-muted">
                Click column headers to sort
              </p>
            ) : null}
          </div>

          {loadingDetails ? (
            <div
              className="h-56 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60"
              role="status"
              aria-label="Loading series data"
            />
          ) : tab === 'standings' ? (
            standings.length === 0 ? (
              <div className="rounded-2xl border border-kb-border bg-kb-card p-8 text-center">
                <p className="text-sm font-bold text-kb-text">Points table unavailable</p>
                <p className="mt-1 text-xs text-kb-muted">
                  This competition format does not currently have published standings on Sportmonks.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-kb-border bg-kb-card shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-kb-border bg-gradient-to-r from-[#0b2545] to-[#123866] px-4 py-3 text-white">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider">
                    {selectedLeague.name} · Points Table
                  </h2>
                  {showQualificationZone ? (
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-200">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
                      Top 4 qualification zone
                    </span>
                  ) : null}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] border-collapse text-left">
                    <thead className="border-b border-kb-border bg-kb-surface/50 text-[10px] font-bold uppercase tracking-wider text-kb-muted sm:text-[11px]">
                      <tr>
                        <th scope="col" className="w-12 py-2.5 pl-4 pr-2">
                          <button
                            type="button"
                            onClick={() => handleSort('position')}
                            className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                          >
                            #
                            <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                          </button>
                        </th>
                        <th scope="col" className="px-2 py-2.5">Team</th>
                        <th scope="col" className="px-2 py-2.5 text-right">P</th>
                        <th scope="col" className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('won')}
                            className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                          >
                            W
                            <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                          </button>
                        </th>
                        <th scope="col" className="px-2 py-2.5 text-right">L</th>
                        <th scope="col" className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('points')}
                            className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                          >
                            Pts
                            <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                          </button>
                        </th>
                        <th scope="col" className="py-2.5 pr-4 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleSort('netRunRate')}
                            className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                          >
                            NRR
                            <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                          </button>
                        </th>
                        <th scope="col" className="hidden py-2.5 pr-4 pl-2 text-right md:table-cell">
                          Form
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kb-border/80 text-xs sm:text-sm">
                      {sortedStandings.map((row) => {
                        const qualified = showQualificationZone && row.position <= 4
                        return (
                          <tr
                            key={`${row.position}-${row.teamId}`}
                            className={`transition-colors hover:bg-kb-surface/50 ${
                              qualified ? 'border-l-4 border-l-emerald-500' : 'border-l-4 border-l-transparent'
                            }`}
                          >
                            <td className="py-3 pl-3 pr-2 font-bold tabular-nums text-kb-muted">
                              {row.position}
                            </td>
                            <td className="px-2 py-3">
                              <Link
                                href={`/team?id=${row.teamId}`}
                                className="flex min-w-0 items-center gap-2.5 font-bold text-kb-text hover:text-kb-primary"
                              >
                                <TeamLogo
                                  name={row.teamName}
                                  code={row.teamCode}
                                  imagePath={row.teamImagePath}
                                />
                                <span className="truncate">{row.teamName}</span>
                              </Link>
                            </td>
                            <td className="px-2 py-3 text-right tabular-nums text-kb-muted">
                              {row.played}
                            </td>
                            <td className="px-2 py-3 text-right font-semibold tabular-nums text-kb-text">
                              {row.won}
                            </td>
                            <td className="px-2 py-3 text-right tabular-nums text-kb-muted">
                              {row.lost}
                            </td>
                            <td className="px-2 py-3 text-right font-extrabold tabular-nums text-kb-primary">
                              {row.points}
                            </td>
                            <td
                              className={`py-3 pr-4 pl-2 text-right font-semibold tabular-nums ${
                                row.netRunRate > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : row.netRunRate < 0
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-kb-muted'
                              }`}
                            >
                              {row.netRunRate > 0
                                ? `+${row.netRunRate.toFixed(2)}`
                                : row.netRunRate.toFixed(2)}
                            </td>
                            <td className="hidden py-3 pr-4 pl-2 text-right md:table-cell">
                              <div className="inline-flex items-center justify-end gap-1">
                                {(row.recentForm ?? []).slice(-5).map((f, i) => (
                                  <span
                                    key={`${row.teamId}-f-${i}`}
                                    className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-extrabold ${
                                      f === 'W'
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : f === 'L'
                                          ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                          : 'bg-kb-surface text-kb-muted'
                                    }`}
                                  >
                                    {f}
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : tab === 'results' ? (
            results.length === 0 ? (
              <p className="rounded-2xl border border-kb-border bg-kb-card p-6 text-center text-xs text-kb-muted">
                No completed results found for this series.
              </p>
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {results.map((m) => (
                  <ResultMatchCard key={m.id} match={m} />
                ))}
              </div>
            )
          ) : upcoming.length === 0 ? (
            <p className="rounded-2xl border border-kb-border bg-kb-card p-6 text-center text-xs text-kb-muted">
              No upcoming fixtures scheduled for this series.
            </p>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((m) => (
                <UpcomingMatchCard key={m.id} match={m} nowMs={nowMs} />
              ))}
            </div>
          )}
        </section>
      ) : null}
    </main>
  )
}
