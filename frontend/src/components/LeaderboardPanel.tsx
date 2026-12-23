'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ChevronRight, RefreshCw, Trophy } from 'lucide-react'
import { ApiClientError, getCricketSeries, getCricketStandings } from '@/lib/api'
import type {
  LeaderboardEntry,
  LeagueDto,
  StandingEntryDto,
  UserDto,
} from '@/lib/types'
import { TeamLogo } from './MatchCards'

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[]
  isLoading: boolean
  error: string | null
  currentUser: UserDto | null
  onRefresh: () => void
  scope?: 'cycle' | 'all'
  onScopeChange?: (scope: 'cycle' | 'all') => void
  onGoToPredict?: () => void
}

export function LeaderboardPanel({
  entries,
  isLoading,
  error,
  currentUser,
  onRefresh,
  scope = 'cycle',
  onScopeChange,
  onGoToPredict,
}: LeaderboardPanelProps) {
  const [series, setSeries] = useState<LeagueDto[]>([])
  const [selectedSeasonId, setSelectedSeasonId] = useState<number | null>(null)
  const [standings, setStandings] = useState<StandingEntryDto[]>([])
  const [loadingStandings, setLoadingStandings] = useState(false)
  const [standingsError, setStandingsError] = useState<string | null>(null)

  const loadSeries = useCallback(async () => {
    try {
      const res = await getCricketSeries()
      const withSeasons = (res.series ?? []).filter(
        (l): l is LeagueDto & { seasonId: number } => l.seasonId !== null,
      )
      setSeries(withSeasons)
      if (withSeasons.length > 0) {
        setSelectedSeasonId((prev) => {
          if (prev !== null && withSeasons.some((l) => l.seasonId === prev)) return prev
          const preferredLeague = withSeasons.find((l) => l.type === 'league')
          return (preferredLeague ?? withSeasons[0]).seasonId
        })
      }
    } catch {
      // Keep standings silent when upstream API or test mocks don't supply series data.
    }
  }, [])

  const loadStandings = useCallback(async (seasonId: number) => {
    setLoadingStandings(true)
    setStandingsError(null)
    try {
      const res = await getCricketStandings(seasonId)
      setStandings(res.standings ?? [])
      if (res.error) setStandingsError(res.error)
    } catch (err) {
      setStandingsError(
        err instanceof ApiClientError ? err.message : 'Unable to load tournament points table.',
      )
    } finally {
      setLoadingStandings(false)
    }
  }, [])

  useEffect(() => {
    void loadSeries()
  }, [loadSeries])

  useEffect(() => {
    if (selectedSeasonId !== null) {
      void loadStandings(selectedSeasonId)
    }
  }, [selectedSeasonId, loadStandings])

  const activeLeague = series.find((l) => l.seasonId === selectedSeasonId) ?? null
  const uniqueStandings = Array.from(
    new Map(standings.map((s) => [`${s.teamId}-${s.position}`, s])).values(),
  )

  return (
    <section id="panel-table" aria-labelledby="table-heading" className="space-y-4">
      {/* Fan Prediction Leaderboard */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="table-heading" className="text-sm font-bold uppercase tracking-wide text-kb-text">
              Fan Leaderboard
            </h2>
            <p className="text-[11px] text-kb-muted">+10 pts exact · +3 pts adjacent over</p>
          </div>
          <div className="flex items-center gap-1.5">
            {onScopeChange ? (
              <div
                role="group"
                aria-label="Leaderboard timeframe"
                className="inline-flex rounded-lg border border-kb-border bg-kb-card p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={scope === 'cycle'}
                  onClick={() => onScopeChange('cycle')}
                  className={`min-h-[30px] rounded-md px-2 text-[11px] font-bold transition-colors ${
                    scope === 'cycle'
                      ? 'bg-[#1677C8] text-white'
                      : 'text-kb-muted hover:text-kb-text'
                  }`}
                >
                  Current
                </button>
                <button
                  type="button"
                  aria-pressed={scope === 'all'}
                  onClick={() => onScopeChange('all')}
                  className={`min-h-[30px] rounded-md px-2 text-[11px] font-bold transition-colors ${
                    scope === 'all'
                      ? 'bg-[#1677C8] text-white'
                      : 'text-kb-muted hover:text-kb-text'
                  }`}
                >
                  All-Time
                </button>
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => {
                onRefresh()
                if (selectedSeasonId !== null) void loadStandings(selectedSeasonId)
              }}
              disabled={isLoading}
              aria-label="Refresh leaderboard"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-kb-border bg-kb-card px-2.5 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {error ? (
          <div
            role="alert"
            className="flex items-start justify-between gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="shrink-0 rounded-md border border-red-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
            >
              Retry
            </button>
          </div>
        ) : null}

        {isLoading && entries.length === 0 ? (
          <div
            className="space-y-2 rounded-xl border border-kb-border bg-kb-card p-4"
            role="status"
            aria-label="Loading leaderboard"
          >
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-8 animate-pulse rounded bg-kb-surface/60" />
            ))}
          </div>
        ) : null}

        {!isLoading && !error && entries.length === 0 ? (
          <div className="rounded-xl border border-dashed border-kb-border bg-kb-card p-5 text-center">
            <Trophy className="mx-auto h-5 w-5 text-kb-muted" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-kb-text">No scores on the board yet</p>
            <p className="mt-1 text-xs text-kb-muted">
              {scope === 'cycle'
                ? 'Predict an over and check back after it completes — or switch to All-Time.'
                : 'Predict an over and check back after it completes to see live rankings.'}
            </p>
            {onGoToPredict ? (
              <button
                type="button"
                onClick={onGoToPredict}
                className="mt-3 inline-flex min-h-[36px] items-center rounded-lg bg-[#1677C8] px-3.5 text-xs font-bold text-white hover:bg-[#1262A8]"
              >
                Predict Next Over
              </button>
            ) : null}
          </div>
        ) : null}

        {entries.length > 0 ? (
          <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
            <table className="w-full table-fixed border-collapse text-left text-xs sm:text-sm">
              <thead className="border-b border-kb-border bg-kb-surface text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
                <tr>
                  <th scope="col" className="w-[11%] py-2.5 pr-1 pl-3">#</th>
                  <th scope="col" className="w-[43%] px-1 py-2.5">Fan</th>
                  <th scope="col" className="w-[15%] px-1 py-2.5 text-right">Pts</th>
                  <th scope="col" className="w-[15%] px-1 py-2.5 text-right">Exact</th>
                  <th scope="col" className="w-[16%] py-2.5 pr-3 pl-1 text-right">Near</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kb-border">
                {entries.map((entry) => {
                  const isMe = currentUser?.id === entry.userId
                  return (
                    <tr
                      key={entry.userId}
                      className={isMe ? 'bg-kb-surface' : 'hover:bg-kb-surface/40'}
                    >
                      <td className="py-2.5 pr-1 pl-3 font-extrabold tabular-nums text-kb-primary">
                        {entry.rank}
                      </td>
                      <td className="truncate px-1 py-2.5 font-medium text-kb-text">
                        {entry.name}
                        {isMe ? (
                          <span className="ml-1.5 rounded bg-[#1677C8] px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                            You
                          </span>
                        ) : null}
                      </td>
                      <td className="px-1 py-2.5 text-right font-extrabold tabular-nums text-kb-primary">
                        {entry.points}
                      </td>
                      <td className="px-1 py-2.5 text-right tabular-nums text-kb-muted">
                        {entry.exact}
                      </td>
                      <td className="py-2.5 pr-3 pl-1 text-right tabular-nums text-kb-muted">
                        {entry.near}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {/* Real Sportmonks Tournament Points Table */}
      {series.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wide text-kb-text">
              Points Table
            </h3>
            {selectedSeasonId !== null ? (
              <Link
                href={`/series?seasonId=${selectedSeasonId}`}
                className="inline-flex items-center gap-0.5 text-xs font-bold text-kb-primary hover:underline"
              >
                Full Series
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>

          <div
            className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5"
            role="tablist"
            aria-label="Tournament standings"
          >
            {series.map((l) => {
              const active = l.seasonId === selectedSeasonId
              return (
                <button
                  key={l.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => l.seasonId !== null && setSelectedSeasonId(l.seasonId)}
                  className={`min-h-[34px] shrink-0 rounded-full border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'border-[#1677C8] bg-[#1677C8] text-white'
                      : 'border-kb-border bg-kb-card text-kb-text hover:bg-kb-surface'
                  }`}
                >
                  {l.code || l.name}
                </button>
              )
            })}
          </div>

          {standingsError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{standingsError}</span>
            </div>
          ) : null}

          {loadingStandings ? (
            <div
              className="h-44 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60"
              role="status"
              aria-label="Loading tournament points table"
            />
          ) : uniqueStandings.length > 0 ? (
            <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
              {activeLeague ? (
                <div className="border-b border-kb-border border-l-4 border-l-[#1677C8] bg-kb-surface px-3 py-2">
                  <p className="truncate text-[11px] font-extrabold uppercase tracking-wider text-kb-text">
                    {activeLeague.name} ({uniqueStandings.length})
                  </p>
                </div>
              ) : null}
              <table className="w-full table-fixed border-collapse text-left text-xs">
                <thead className="border-b border-kb-border text-[10px] font-bold uppercase tracking-wide text-kb-muted">
                  <tr>
                    <th scope="col" className="w-[9%] py-2 pr-1 pl-2.5">#</th>
                    <th scope="col" className="w-[39%] px-1 py-2">Team</th>
                    <th scope="col" className="w-[9%] px-0.5 py-2 text-right">P</th>
                    <th scope="col" className="w-[9%] px-0.5 py-2 text-right">W</th>
                    <th scope="col" className="w-[9%] px-0.5 py-2 text-right">L</th>
                    <th scope="col" className="w-[10%] px-0.5 py-2 text-right">Pts</th>
                    <th scope="col" className="w-[15%] py-2 pr-2.5 pl-0.5 text-right">NRR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-kb-border">
                  {uniqueStandings.slice(0, 12).map((row) => (
                    <tr key={`${row.teamId}-${row.position}`} className="hover:bg-kb-surface/40">
                      <td className="py-2 pr-1 pl-2.5 font-extrabold tabular-nums text-kb-primary">
                        {row.position}
                      </td>
                      <td className="px-1 py-2">
                        <Link
                          href={`/team?id=${row.teamId}`}
                          className="flex min-w-0 items-center gap-1.5 font-bold text-kb-text hover:text-kb-primary"
                        >
                          <TeamLogo
                            name={row.teamName}
                            code={row.teamCode}
                            imagePath={row.teamImagePath}
                          />
                          <span className="truncate">{row.teamName}</span>
                        </Link>
                      </td>
                      <td className="px-0.5 py-2 text-right tabular-nums text-kb-muted">
                        {row.played}
                      </td>
                      <td className="px-0.5 py-2 text-right tabular-nums text-kb-text">
                        {row.won}
                      </td>
                      <td className="px-0.5 py-2 text-right tabular-nums text-kb-muted">
                        {row.lost}
                      </td>
                      <td className="px-0.5 py-2 text-right font-extrabold tabular-nums text-kb-primary">
                        {row.points}
                      </td>
                      <td className="py-2 pr-2.5 pl-0.5 text-right tabular-nums text-kb-muted">
                        {row.netRunRate >= 0 ? `+${row.netRunRate.toFixed(2)}` : row.netRunRate.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-4 text-center text-xs text-kb-muted">
              No points table published for this tournament yet.
            </div>
          )}
        </div>
      ) : null}
    </section>
  )
}
