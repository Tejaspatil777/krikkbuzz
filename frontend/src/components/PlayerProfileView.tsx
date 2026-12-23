'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react'
import { ApiClientError, getCricketPlayerProfile } from '@/lib/api'
import { formatIstDate } from '@/lib/cricket-format'
import type { PlayerProfileDto } from '@/lib/types'
import { PlayerAvatar } from './TeamDetailView'

interface FormatAggregate {
  type: string
  batMatches: number
  batInnings: number
  runs: number
  balls: number
  highest: number
  fours: number
  sixes: number
  hundreds: number
  fifties: number
  notOuts: number
  bowlMatches: number
  bowlOvers: number
  wickets: number
  bowlRuns: number
  fiveWickets: number
}

function aggregateByFormat(career: PlayerProfileDto['career']): FormatAggregate[] {
  const map = new Map<string, FormatAggregate>()
  for (const row of career) {
    const key = row.type || 'Other'
    const acc = map.get(key) ?? {
      type: key,
      batMatches: 0,
      batInnings: 0,
      runs: 0,
      balls: 0,
      highest: 0,
      fours: 0,
      sixes: 0,
      hundreds: 0,
      fifties: 0,
      notOuts: 0,
      bowlMatches: 0,
      bowlOvers: 0,
      wickets: 0,
      bowlRuns: 0,
      fiveWickets: 0,
    }
    if (row.batting) {
      acc.batMatches += row.batting.matches
      acc.batInnings += row.batting.innings
      acc.runs += row.batting.runs
      acc.balls += row.batting.ballsFaced
      acc.highest = Math.max(acc.highest, row.batting.highest)
      acc.fours += row.batting.fours
      acc.sixes += row.batting.sixes
      acc.hundreds += row.batting.hundreds
      acc.fifties += row.batting.fifties
      acc.notOuts += row.batting.notOuts
    }
    if (row.bowling) {
      acc.bowlMatches += row.bowling.matches
      acc.bowlOvers += row.bowling.overs
      acc.wickets += row.bowling.wickets
      acc.bowlRuns += row.bowling.runs
      acc.fiveWickets += row.bowling.fiveWickets
    }
    map.set(key, acc)
  }
  return Array.from(map.values()).filter((a) => a.batMatches > 0 || a.bowlMatches > 0)
}

export function PlayerProfileView({ playerId }: { playerId: string | null }) {
  const [player, setPlayer] = useState<PlayerProfileDto | null>(null)
  const [loading, setLoading] = useState(Boolean(playerId))
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!playerId || !/^\d+$/.test(playerId)) {
      setLoading(false)
      setError('Select a player from a scorecard, team squad, or the Players page.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await getCricketPlayerProfile(playerId)
      setPlayer(res)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load player profile.')
    } finally {
      setLoading(false)
    }
  }, [playerId])

  useEffect(() => {
    void load()
  }, [load])

  const formats = useMemo(
    () => (player ? aggregateByFormat(player.career) : []),
    [player],
  )

  return (
    <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-3 py-4 sm:px-4 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/players"
          className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-semibold text-kb-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Players
        </Link>
        {playerId && /^\d+$/.test(playerId) ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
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

      {loading && !player ? (
        <div className="space-y-4" role="status" aria-label="Loading player profile">
          <div className="h-36 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60" />
          <div className="h-52 animate-pulse rounded-xl border border-kb-border bg-kb-surface/50" />
        </div>
      ) : null}

      {player ? (
        <>
          {/* Bio Header */}
          <section className="flex flex-col gap-4 rounded-2xl border border-kb-border bg-kb-surface p-4 sm:flex-row sm:items-center sm:p-5">
            <PlayerAvatar name={player.name} imagePath={player.imagePath} size="lg" />
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-extrabold text-kb-text">{player.name}</h1>
              <p className="mt-0.5 text-sm font-medium text-kb-primary">
                {[player.country, player.position].filter(Boolean).join(' · ') || 'Cricketer'}
              </p>

              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                {player.dateOfBirth ? (
                  <div>
                    <dt className="font-bold uppercase tracking-wide text-kb-muted">Born</dt>
                    <dd className="text-kb-text">{formatIstDate(player.dateOfBirth)}</dd>
                  </div>
                ) : null}
                {player.battingStyle ? (
                  <div>
                    <dt className="font-bold uppercase tracking-wide text-kb-muted">Batting</dt>
                    <dd className="text-kb-text capitalize">{player.battingStyle.replace(/-/g, ' ')}</dd>
                  </div>
                ) : null}
                {player.bowlingStyle ? (
                  <div>
                    <dt className="font-bold uppercase tracking-wide text-kb-muted">Bowling</dt>
                    <dd className="text-kb-text capitalize">{player.bowlingStyle.replace(/-/g, ' ')}</dd>
                  </div>
                ) : null}
              </dl>

              {player.currentTeams.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {Array.from(new Map(player.currentTeams.map((t) => [t.id, t])).values()).map((t) => (
                    <Link
                      key={t.id}
                      href={`/team?id=${t.id}`}
                      className="rounded-full border border-kb-border bg-kb-card px-2.5 py-1 text-[11px] font-bold text-kb-text hover:border-kb-primary hover:text-kb-primary"
                    >
                      {t.name}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          </section>

          {/* Career Statistics by Format */}
          {formats.length === 0 ? (
            <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
              <p className="text-sm font-bold text-kb-text">Career statistics unavailable</p>
              <p className="mt-1 text-xs text-kb-muted">
                Sportmonks did not return career stats for this player.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Batting Career */}
              <section className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
                <div className="border-b border-kb-border bg-kb-surface px-3.5 py-2.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-kb-text">
                    Batting Career (Sportmonks verified)
                  </h2>
                </div>
                <table className="w-full table-fixed border-collapse text-left sm:table-auto">
                  <thead className="border-b border-kb-border text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
                    <tr>
                      <th scope="col" className="w-[22%] py-2 pr-1 pl-3 sm:w-auto sm:px-3">Format</th>
                      <th scope="col" className="w-[12%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Mat</th>
                      <th scope="col" className="w-[16%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Runs</th>
                      <th scope="col" className="w-[13%] px-1 py-2 text-right sm:w-auto sm:px-2.5">HS</th>
                      <th scope="col" className="w-[13%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Avg</th>
                      <th scope="col" className="w-[14%] px-1 py-2 text-right sm:w-auto sm:px-2.5">SR</th>
                      <th scope="col" className="w-[10%] py-2 pr-3 pl-1 text-right sm:w-auto sm:px-2.5">50s</th>
                      <th scope="col" className="hidden py-2 pr-3.5 pl-2 text-right sm:table-cell">100s</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-kb-border text-xs sm:text-sm">
                    {formats.filter((f) => f.batMatches > 0).map((f) => {
                      const outs = f.batInnings - f.notOuts
                      const avg = outs > 0 ? (f.runs / outs).toFixed(2) : f.runs > 0 ? '—' : '0.00'
                      const sr = f.balls > 0 ? ((f.runs * 100) / f.balls).toFixed(1) : '0.0'
                      return (
                        <tr key={f.type}>
                          <td className="py-2 pr-1 pl-3 font-bold text-kb-primary sm:px-3">{f.type}</td>
                          <td className="px-1 py-2 text-right tabular-nums text-kb-muted sm:px-2.5">{f.batMatches}</td>
                          <td className="px-1 py-2 text-right font-extrabold tabular-nums text-kb-text sm:px-2.5">{f.runs}</td>
                          <td className="px-1 py-2 text-right tabular-nums text-kb-muted sm:px-2.5">{f.highest}</td>
                          <td className="px-1 py-2 text-right tabular-nums text-kb-muted sm:px-2.5">{avg}</td>
                          <td className="px-1 py-2 text-right tabular-nums text-kb-muted sm:px-2.5">{sr}</td>
                          <td className="py-2 pr-3 pl-1 text-right tabular-nums text-kb-muted sm:px-2.5">{f.fifties}</td>
                          <td className="hidden py-2 pr-3.5 pl-2 text-right tabular-nums text-kb-muted sm:table-cell">{f.hundreds}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </section>

              {/* Bowling Career */}
              {formats.some((f) => f.bowlMatches > 0) ? (
                <section className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
                  <div className="border-b border-kb-border bg-kb-surface px-3.5 py-2.5">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-kb-text">
                      Bowling Career (Sportmonks verified)
                    </h2>
                  </div>
                  <table className="w-full table-fixed border-collapse text-left sm:table-auto">
                    <thead className="border-b border-kb-border text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
                      <tr>
                        <th scope="col" className="w-[22%] py-2 pr-1 pl-3 sm:w-auto sm:px-3">Format</th>
                        <th scope="col" className="w-[14%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Mat</th>
                        <th scope="col" className="w-[14%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Wkts</th>
                        <th scope="col" className="w-[18%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Runs</th>
                        <th scope="col" className="w-[16%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Avg</th>
                        <th scope="col" className="w-[16%] py-2 pr-3 pl-1 text-right sm:w-auto sm:px-2.5">Econ</th>
                        <th scope="col" className="hidden py-2 pr-3.5 pl-2 text-right sm:table-cell">5W</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-kb-border text-xs sm:text-sm">
                      {formats.filter((f) => f.bowlMatches > 0).map((f) => {
                        const avg = f.wickets > 0 ? (f.bowlRuns / f.wickets).toFixed(2) : '—'
                        const econ = f.bowlOvers > 0 ? (f.bowlRuns / f.bowlOvers).toFixed(2) : '—'
                        return (
                          <tr key={f.type}>
                            <td className="py-2 pr-1 pl-3 font-bold text-kb-primary sm:px-3">{f.type}</td>
                            <td className="px-1 py-2 text-right tabular-nums text-kb-muted sm:px-2.5">{f.bowlMatches}</td>
                            <td className="px-1 py-2 text-right font-extrabold tabular-nums text-kb-primary sm:px-2.5">{f.wickets}</td>
                            <td className="px-1 py-2 text-right tabular-nums text-kb-muted sm:px-2.5">{f.bowlRuns}</td>
                            <td className="px-1 py-2 text-right tabular-nums text-kb-muted sm:px-2.5">{avg}</td>
                            <td className="py-2 pr-3 pl-1 text-right tabular-nums text-kb-muted sm:px-2.5">{econ}</td>
                            <td className="hidden py-2 pr-3.5 pl-2 text-right tabular-nums text-kb-muted sm:table-cell">{f.fiveWickets}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </section>
              ) : null}
            </div>
          )}
        </>
      ) : null}
    </main>
  )
}
