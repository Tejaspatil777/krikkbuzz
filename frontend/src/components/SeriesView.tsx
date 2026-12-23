'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, RefreshCw, Trophy } from 'lucide-react'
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

type SeriesTab = 'standings' | 'results' | 'upcoming'

export function SeriesView({ initialSeasonId }: { initialSeasonId?: string | null }) {
  const [leagues, setLeagues] = useState<LeagueDto[]>([])
  const [selectedLeague, setSelectedLeague] = useState<LeagueDto | null>(null)
  const [standings, setStandings] = useState<StandingEntryDto[]>([])
  const [results, setResults] = useState<RealFixtureSummaryDto[]>([])
  const [upcoming, setUpcoming] = useState<RealFixtureSummaryDto[]>([])
  const [tab, setTab] = useState<SeriesTab>('standings')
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
      league.seasonId ? getCricketStandings(league.seasonId) : Promise.resolve({ configured: true, standings: [] }),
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
    setLoadingDetails(false)
  }, [])

  useEffect(() => {
    if (selectedLeague) {
      void loadDetails(selectedLeague)
    }
  }, [selectedLeague, loadDetails])

  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-kb-text sm:text-2xl">
            Series &amp; Tournaments
          </h1>
          <p className="mt-0.5 text-xs text-kb-muted sm:text-sm">
            Real points tables, results, and upcoming schedules by competition.
          </p>
        </div>
        {selectedLeague ? (
          <button
            type="button"
            disabled={loadingDetails}
            onClick={() => void loadDetails(selectedLeague)}
            aria-label="Refresh series"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingDetails ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {/* Selectable Series cards */}
      {loadingLeagues ? (
        <div className="grid gap-2.5 sm:grid-cols-3" role="status" aria-label="Loading series">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-16 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60" />
          ))}
        </div>
      ) : leagues.length === 0 ? (
        <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
          <p className="text-sm font-bold text-kb-text">No series available</p>
          <p className="mt-1 text-xs text-kb-muted">
            Check SPORTMONKS_API_KEY in backend/.env.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-2.5 sm:grid-cols-3">
            {[...leagues]
              .sort((a, b) => {
                const aP = isIplLeague(a) ? 0 : a.type === 'league' ? 1 : 2
                const bP = isIplLeague(b) ? 0 : b.type === 'league' ? 1 : 2
                return aP - bP
              })
              .map((l) => {
                const active = selectedLeague?.id === l.id
                return (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedLeague(l)}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#1677C8] bg-kb-surface shadow-xs'
                        : 'border-kb-border bg-kb-card hover:border-kb-primary'
                    }`}
                  >
                    {l.imagePath ? (
                      <img
                        src={l.imagePath}
                        alt={`${l.name} logo`}
                        width={36}
                        height={36}
                        loading="lazy"
                        className="h-9 w-9 shrink-0 rounded-lg border border-kb-border bg-white object-contain p-0.5"
                      />
                    ) : (
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-kb-surface text-kb-primary">
                        <Trophy className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-kb-text">{l.name}</p>
                        {isIplLeague(l) ? (
                          <span className="shrink-0 rounded bg-[#1677C8] px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
                            Featured
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-kb-muted">
                        {[l.code, l.type].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                  </button>
                )
              })}
          </div>
          {!leagues.some(isIplLeague) ? <IplAccessNoticeCard compact /> : null}
        </div>
      )}

      {selectedLeague ? (
        <section className="space-y-3">
          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Series sections"
            className="grid grid-cols-3 rounded-xl border border-kb-border bg-kb-card p-1 sm:inline-flex"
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
                  className={`min-h-[40px] rounded-lg px-3 text-xs font-bold transition-colors sm:px-4 ${
                    active
                      ? 'bg-[#1677C8] text-white'
                      : 'text-kb-muted hover:text-kb-text'
                  }`}
                >
                  {t.label}
                </button>
              )
            })}
          </div>

          {loadingDetails ? (
            <div className="h-56 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60" role="status" aria-label="Loading series data" />
          ) : tab === 'standings' ? (
            standings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
                <p className="text-sm font-bold text-kb-text">Points table unavailable</p>
                <p className="mt-1 text-xs text-kb-muted">
                  This competition format does not currently have published standings on Sportmonks.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
                <div className="border-b border-kb-border border-l-4 border-l-[#1677C8] bg-kb-surface px-3.5 py-2.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-kb-text">
                    {selectedLeague.name} · Points Table
                  </h2>
                </div>
                <table className="w-full table-fixed border-collapse text-left sm:table-auto">
                  <thead className="border-b border-kb-border text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
                    <tr>
                      <th scope="col" className="w-[10%] py-2 pl-3 pr-1 sm:w-12 sm:px-3">#</th>
                      <th scope="col" className="w-[36%] px-1 py-2 sm:w-auto sm:px-3">Team</th>
                      <th scope="col" className="w-[10%] px-1 py-2 text-right sm:w-auto sm:px-2.5">P</th>
                      <th scope="col" className="w-[10%] px-1 py-2 text-right sm:w-auto sm:px-2.5">W</th>
                      <th scope="col" className="w-[10%] px-1 py-2 text-right sm:w-auto sm:px-2.5">L</th>
                      <th scope="col" className="w-[11%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Pts</th>
                      <th scope="col" className="w-[13%] py-2 pr-3 pl-1 text-right sm:w-auto sm:px-3">NRR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-kb-border text-xs sm:text-sm">
                    {standings.map((row) => (
                      <tr key={`${row.position}-${row.teamId}`} className="hover:bg-kb-surface/40">
                        <td className="py-2.5 pl-3 pr-1 font-bold tabular-nums text-kb-muted sm:px-3">
                          {row.position}
                        </td>
                        <td className="px-1 py-2.5 sm:px-3">
                          <Link
                            href={`/team?id=${row.teamId}`}
                            className="flex min-w-0 items-center gap-2 font-bold text-kb-text hover:text-kb-primary"
                          >
                            <TeamLogo
                              name={row.teamName}
                              code={row.teamCode}
                              imagePath={row.teamImagePath}
                            />
                            <span className="truncate">{row.teamName}</span>
                          </Link>
                        </td>
                        <td className="px-1 py-2.5 text-right tabular-nums text-kb-muted sm:px-2.5">
                          {row.played}
                        </td>
                        <td className="px-1 py-2.5 text-right tabular-nums text-kb-text sm:px-2.5">
                          {row.won}
                        </td>
                        <td className="px-1 py-2.5 text-right tabular-nums text-kb-muted sm:px-2.5">
                          {row.lost}
                        </td>
                        <td className="px-1 py-2.5 text-right font-extrabold tabular-nums text-kb-primary sm:px-2.5">
                          {row.points}
                        </td>
                        <td className="py-2.5 pr-3 pl-1 text-right tabular-nums text-kb-muted sm:px-3">
                          {row.netRunRate > 0 ? `+${row.netRunRate.toFixed(2)}` : row.netRunRate.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : tab === 'results' ? (
            results.length === 0 ? (
              <p className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center text-xs text-kb-muted">
                No completed results found for this series.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {results.map((m) => (
                  <ResultMatchCard key={m.id} match={m} />
                ))}
              </div>
            )
          ) : upcoming.length === 0 ? (
            <p className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center text-xs text-kb-muted">
              No upcoming fixtures scheduled for this series.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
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
