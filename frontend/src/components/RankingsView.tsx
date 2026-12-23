'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Info, RefreshCw } from 'lucide-react'
import { ApiClientError, getCricketPlayerRankings, getCricketRankings } from '@/lib/api'
import { formatIstDateTime } from '@/lib/cricket-format'
import type { PlayerRankingsResponse, RankingGroupDto } from '@/lib/types'
import { TeamLogo } from './MatchCards'
import { PlayerAvatar } from './TeamDetailView'

const TEAM_FORMATS = ['TEST', 'ODI', 'T20I'] as const
const PLAYER_FORMATS = ['T20I', 'ODI', 'T20', 'Test'] as const
const GENDERS = ['men', 'women'] as const

type MainTab = 'teams' | 'players'
type PlayerCategory = 'batting' | 'bowling' | 'allRounders'

export function RankingsView() {
  const [mainTab, setMainTab] = useState<MainTab>('teams')

  // Team rankings state
  const [groups, setGroups] = useState<RankingGroupDto[]>([])
  const [gender, setGender] = useState<'men' | 'women'>('men')
  const [format, setFormat] = useState<'TEST' | 'ODI' | 'T20I'>('T20I')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Player performance rankings state
  const [playerGender, setPlayerGender] = useState<'men' | 'women'>('men')
  const [selectedTeamId, setSelectedTeamId] = useState<string>('10') // India default
  const [playerFormat, setPlayerFormat] = useState<string>('T20I')
  const [playerCat, setPlayerCat] = useState<PlayerCategory>('batting')
  const [playerData, setPlayerData] = useState<PlayerRankingsResponse | null>(null)
  const [loadingPlayers, setLoadingPlayers] = useState(false)
  const [playerError, setPlayerError] = useState<string | null>(null)

  const loadTeams = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getCricketRankings()
      setGroups(res.rankings)
      if (res.error) setError(res.error)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load ICC rankings.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadTeams()
  }, [loadTeams])

  const loadPlayers = useCallback(async () => {
    setLoadingPlayers(true)
    setPlayerError(null)
    try {
      const res = await getCricketPlayerRankings({
        teamId: selectedTeamId,
        seasonId: 1715,
        format: playerFormat,
        gender: playerGender,
      })
      setPlayerData(res)
      if (res.error) setPlayerError(res.error)
    } catch (err) {
      setPlayerError(
        err instanceof ApiClientError ? err.message : 'Unable to load player rankings.',
      )
    } finally {
      setLoadingPlayers(false)
    }
  }, [selectedTeamId, playerFormat, playerGender])

  useEffect(() => {
    if (mainTab === 'players') {
      void loadPlayers()
    }
  }, [mainTab, loadPlayers])

  const activeGroup = groups.find(
    (g) => g.gender.toLowerCase() === gender && g.type.toUpperCase() === format,
  )
  const uniqueTeams = activeGroup
    ? Array.from(new Map(activeGroup.teams.map((t) => [t.teamId, t])).values())
    : []

  // Collect unique ranked countries filtered by selected player gender
  const rankedCountries = useMemo(() => {
    const map = new Map<number, { id: number; name: string; code: string }>()
    for (const g of groups) {
      if (g.gender.toLowerCase() !== playerGender) continue
      for (const t of g.teams) {
        if (!map.has(t.teamId)) map.set(t.teamId, { id: t.teamId, name: t.name, code: t.code })
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [groups, playerGender])

  const switchPlayerGender = (nextGender: 'men' | 'women') => {
    if (nextGender === playerGender) return
    setPlayerGender(nextGender)
    setPlayerData(null)
    const matching = groups
      .filter((g) => g.gender.toLowerCase() === nextGender)
      .flatMap((g) => g.teams)
    const preferred =
      nextGender === 'women'
        ? matching.find((t) => t.teamId === 78 || /^india\b/i.test(t.name))
        : matching.find((t) => t.teamId === 10 || /^india\b/i.test(t.name))
    const fallback = preferred ?? matching[0]
    setSelectedTeamId(fallback ? String(fallback.teamId) : nextGender === 'women' ? '78' : '10')
  }

  const playerRows = playerData
    ? playerCat === 'batting'
      ? playerData.batting
      : playerCat === 'bowling'
        ? playerData.bowling
        : playerData.allRounders
    : []

  const openCountryPlayers = (teamId: number, fmt?: string) => {
    setPlayerGender(gender)
    setSelectedTeamId(String(teamId))
    if (fmt && (fmt === 'T20I' || fmt === 'ODI')) {
      setPlayerFormat(fmt)
    } else if (fmt === 'TEST') {
      setPlayerFormat('Test')
    }
    setMainTab('players')
  }

  return (
    <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-kb-text sm:text-2xl">
            Rankings
          </h1>
          <p className="mt-0.5 text-xs text-kb-muted sm:text-sm">
            Official ICC team rankings &amp; player career performance rankings by country and format.
          </p>
        </div>
        <button
          type="button"
          disabled={mainTab === 'teams' ? loading : loadingPlayers}
          onClick={() => void (mainTab === 'teams' ? loadTeams() : loadPlayers())}
          aria-label="Refresh rankings"
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${(mainTab === 'teams' ? loading : loadingPlayers) ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Main mode switcher */}
      <div
        role="tablist"
        aria-label="Ranking type"
        className="grid w-full grid-cols-2 rounded-xl border border-kb-border bg-kb-card p-1 sm:inline-flex sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'teams'}
          onClick={() => setMainTab('teams')}
          className={`min-h-[42px] rounded-lg px-4 text-xs font-extrabold uppercase tracking-wide transition-colors ${
            mainTab === 'teams' ? 'bg-[#1677C8] text-white' : 'text-kb-muted hover:text-kb-text'
          }`}
        >
          Team Rankings
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'players'}
          onClick={() => setMainTab('players')}
          className={`min-h-[42px] rounded-lg px-4 text-xs font-extrabold uppercase tracking-wide transition-colors ${
            mainTab === 'players' ? 'bg-[#1677C8] text-white' : 'text-kb-muted hover:text-kb-text'
          }`}
        >
          Player Rankings
        </button>
      </div>

      {mainTab === 'teams' ? (
        <>
          {/* Team ranking filters */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-kb-border bg-kb-surface/60 p-3">
            <div className="inline-flex rounded-xl border border-kb-border bg-kb-card p-1" role="group" aria-label="Gender">
              {GENDERS.map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={gender === g}
                  onClick={() => setGender(g)}
                  className={`min-h-[36px] rounded-lg px-4 text-xs font-bold capitalize transition-colors ${
                    gender === g ? 'bg-[#1677C8] text-white' : 'text-kb-muted hover:text-kb-text'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="inline-flex rounded-xl border border-kb-border bg-kb-card p-1" role="group" aria-label="Format">
              {TEAM_FORMATS.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={format === f}
                  onClick={() => setFormat(f)}
                  className={`min-h-[36px] rounded-lg px-3.5 text-xs font-bold transition-colors ${
                    format === f ? 'bg-[#1677C8] text-white' : 'text-kb-muted hover:text-kb-text'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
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

          {loading ? (
            <div className="h-64 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60" role="status" aria-label="Loading rankings" />
          ) : uniqueTeams.length === 0 ? (
            <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
              <p className="text-sm font-bold text-kb-text">
                No {gender}&rsquo;s {format} rankings published
              </p>
              <p className="mt-1 text-xs text-kb-muted">
                Select another format or category to view official ICC team standings.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-kb-border border-l-4 border-l-[#1677C8] bg-kb-surface px-3.5 py-2.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-kb-text">
                  {gender === 'men' ? "Men's" : "Women's"} {format} Rankings ({uniqueTeams.length})
                </h2>
                {activeGroup?.updatedAt ? (
                  <span className="text-[10px] font-medium text-kb-muted">
                    {formatIstDateTime(activeGroup.updatedAt)}
                  </span>
                ) : null}
              </div>
              <table className="w-full table-fixed border-collapse text-left sm:table-auto">
                <thead className="border-b border-kb-border text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
                  <tr>
                    <th scope="col" className="w-[12%] py-2 pr-1 pl-3 sm:w-14 sm:px-3">Rank</th>
                    <th scope="col" className="w-[42%] px-1 py-2 sm:w-auto sm:px-3">Team</th>
                    <th scope="col" className="w-[15%] px-1 py-2 text-right sm:w-auto sm:px-3">Rating</th>
                    <th scope="col" className="hidden px-3 py-2 text-right sm:table-cell">Points</th>
                    <th scope="col" className="w-[31%] py-2 pr-3 pl-1 text-right sm:w-auto sm:px-3">Players</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-kb-border text-xs sm:text-sm">
                  {uniqueTeams.map((t) => (
                    <tr key={t.teamId} className="hover:bg-kb-surface/40">
                      <td className="py-2.5 pr-1 pl-3 font-extrabold tabular-nums text-kb-primary sm:px-3">
                        {t.position}
                      </td>
                      <td className="px-1 py-2.5 sm:px-3">
                        <Link
                          href={`/team?id=${t.teamId}`}
                          className="flex min-w-0 items-center gap-2 font-bold text-kb-text hover:text-kb-primary"
                        >
                          <TeamLogo name={t.name} code={t.code} imagePath={t.imagePath} />
                          <span className="truncate">{t.name}</span>
                        </Link>
                      </td>
                      <td className="px-1 py-2.5 text-right font-extrabold tabular-nums text-kb-text sm:px-3">
                        {t.rating}
                      </td>
                      <td className="hidden px-3 py-2.5 text-right tabular-nums text-kb-muted sm:table-cell">
                        {t.points}
                      </td>
                      <td className="py-2.5 pr-3 pl-1 text-right sm:px-3">
                        <button
                          type="button"
                          onClick={() => openCountryPlayers(t.teamId, format)}
                          className="inline-flex min-h-[30px] items-center rounded-lg border border-kb-border bg-kb-surface px-2 text-[11px] font-bold whitespace-nowrap text-kb-primary hover:bg-[#1677C8] hover:text-white"
                        >
                          Rank Players
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Honest transparency banner */}
          <div className="flex items-start gap-2 rounded-xl border border-kb-border bg-kb-surface/60 p-3 text-xs text-kb-text">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-kb-primary" aria-hidden="true" />
            <span>
              <strong>Transparent note:</strong> Sportmonks v2.0 does not publish official ICC player rating points.{' '}
              {playerGender === 'women'
                ? "Women's rankings are computed strictly from real Sportmonks country women's player career statistics (runs, wickets, averages, strike rate, economy, 50s/100s/5Ws) because Sportmonks v2.0 does not expose women's season squads."
                : 'Players below are ranked strictly from real Sportmonks career statistics (runs, wickets, averages, strike rate, economy, 50s/100s/5Ws) with a computed Performance Score (Score).'}
            </span>
          </div>

          {/* Player ranking filters */}
          <div className="space-y-2.5 rounded-2xl border border-kb-border bg-kb-surface/60 p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-kb-muted">
                  Category
                </span>
                <div
                  className="mt-1 grid grid-cols-2 gap-1 rounded-xl border border-kb-border bg-kb-card p-1"
                  role="group"
                  aria-label="Player gender"
                >
                  {GENDERS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={playerGender === g}
                      onClick={() => switchPlayerGender(g)}
                      className={`min-h-[32px] rounded-lg text-xs font-bold capitalize transition-colors ${
                        playerGender === g ? 'bg-[#1677C8] text-white' : 'text-kb-muted hover:text-kb-text'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-w-0">
                <label htmlFor="ranking-country" className="block text-[10px] font-bold uppercase tracking-wide text-kb-muted">
                  Country
                </label>
                <select
                  id="ranking-country"
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-card px-2.5 text-sm font-semibold text-kb-text focus:border-kb-primary focus:outline-none"
                >
                  {rankedCountries.length === 0 ? (
                    <option value={playerGender === 'women' ? '78' : '10'}>
                      {playerGender === 'women' ? 'India W (IND-W)' : 'India (IND)'}
                    </option>
                  ) : null}
                  {rankedCountries.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-kb-muted">
                  Format
                </span>
                <div className="mt-1 grid grid-cols-4 gap-1 rounded-xl border border-kb-border bg-kb-card p-1">
                  {PLAYER_FORMATS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={playerFormat === f}
                      onClick={() => setPlayerFormat(f)}
                      className={`min-h-[32px] rounded-lg text-xs font-bold transition-colors ${
                        playerFormat === f ? 'bg-[#1677C8] text-white' : 'text-kb-muted hover:text-kb-text'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1 rounded-xl border border-kb-border bg-kb-card p-1" role="group" aria-label="Player category">
              {(
                [
                  { id: 'batting', label: 'Batters' },
                  { id: 'bowling', label: 'Bowlers' },
                  { id: 'allRounders', label: 'All-rounders' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={playerCat === c.id}
                  onClick={() => setPlayerCat(c.id)}
                  className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors ${
                    playerCat === c.id ? 'bg-[#1677C8] text-white' : 'text-kb-muted hover:text-kb-text'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {playerError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{playerError}</span>
            </div>
          ) : null}

          {loadingPlayers ? (
            <div className="h-64 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60" role="status" aria-label="Loading player performance rankings" />
          ) : playerRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
              <p className="text-sm font-bold text-kb-text">
                No {playerFormat} career stats found for this squad
              </p>
              <p className="mt-1 text-xs text-kb-muted">
                Try switching format (e.g., T20I or T20) or choosing another country from the T20I season.
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
              <div className="border-b border-kb-border border-l-4 border-l-[#1677C8] bg-kb-surface px-3.5 py-2.5">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-kb-text">
                  {playerData?.teamName ? `${playerData.teamName} · ` : ''}
                  {playerGender === 'women' ? "Women's " : "Men's "}
                  {playerFormat}{' '}
                  {playerCat === 'batting'
                    ? 'Batters'
                    : playerCat === 'bowling'
                      ? 'Bowlers'
                      : 'All-rounders'}{' '}
                  ({playerRows.length})
                </h2>
              </div>

              <table className="w-full table-fixed border-collapse text-left sm:table-auto">
                <thead className="border-b border-kb-border text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
                  <tr>
                    <th scope="col" className="w-[10%] py-2 pr-1 pl-3 sm:w-12 sm:px-3">#</th>
                    <th scope="col" className="w-[40%] px-1 py-2 sm:w-auto sm:px-3">Player</th>
                    {playerCat === 'bowling' ? (
                      <>
                        <th scope="col" className="w-[12%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Wkts</th>
                        <th scope="col" className="w-[13%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Econ</th>
                        <th scope="col" className="hidden px-2.5 py-2 text-right sm:table-cell">Avg</th>
                      </>
                    ) : playerCat === 'allRounders' ? (
                      <>
                        <th scope="col" className="w-[13%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Runs</th>
                        <th scope="col" className="w-[12%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Wkts</th>
                        <th scope="col" className="hidden px-2.5 py-2 text-right sm:table-cell">Mat</th>
                      </>
                    ) : (
                      <>
                        <th scope="col" className="w-[13%] px-1 py-2 text-right sm:w-auto sm:px-2.5">Runs</th>
                        <th scope="col" className="w-[12%] px-1 py-2 text-right sm:w-auto sm:px-2.5">SR</th>
                        <th scope="col" className="hidden px-2.5 py-2 text-right sm:table-cell">Avg</th>
                      </>
                    )}
                    <th scope="col" className="w-[25%] py-2 pr-3 pl-1 text-right sm:w-auto sm:px-3">Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-kb-border text-xs sm:text-sm">
                  {playerRows.map((p) => (
                    <tr key={p.playerId} className="hover:bg-kb-surface/40">
                      <td className="py-2.5 pr-1 pl-3 font-extrabold tabular-nums text-kb-primary sm:px-3">
                        {p.rank}
                      </td>
                      <td className="px-1 py-2.5 sm:px-3">
                        <Link
                          href={`/player?id=${p.playerId}`}
                          className="flex min-w-0 items-center gap-2 font-bold text-kb-text hover:text-kb-primary"
                        >
                          <PlayerAvatar name={p.name} imagePath={p.imagePath} />
                          <div className="min-w-0">
                            <p className="truncate leading-tight">{p.name}</p>
                            <p className="text-[10px] font-medium text-kb-muted">
                              {p.matches} mat
                              {playerCat === 'batting' && (p.fifties > 0 || p.hundreds > 0)
                                ? ` · ${p.hundreds}×100 / ${p.fifties}×50`
                                : ''}
                            </p>
                          </div>
                        </Link>
                      </td>
                      {playerCat === 'bowling' ? (
                        <>
                          <td className="px-1 py-2.5 text-right font-extrabold tabular-nums text-kb-text sm:px-2.5">
                            {p.wickets}
                          </td>
                          <td className="px-1 py-2.5 text-right tabular-nums text-kb-muted sm:px-2.5">
                            {p.economy.toFixed(2)}
                          </td>
                          <td className="hidden px-2.5 py-2.5 text-right tabular-nums text-kb-muted sm:table-cell">
                            {p.bowlingAvg.toFixed(2)}
                          </td>
                        </>
                      ) : playerCat === 'allRounders' ? (
                        <>
                          <td className="px-1 py-2.5 text-right font-extrabold tabular-nums text-kb-text sm:px-2.5">
                            {p.runs}
                          </td>
                          <td className="px-1 py-2.5 text-right font-extrabold tabular-nums text-kb-primary sm:px-2.5">
                            {p.wickets}
                          </td>
                          <td className="hidden px-2.5 py-2.5 text-right tabular-nums text-kb-muted sm:table-cell">
                            {p.matches}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-1 py-2.5 text-right font-extrabold tabular-nums text-kb-text sm:px-2.5">
                            {p.runs}
                          </td>
                          <td className="px-1 py-2.5 text-right tabular-nums text-kb-muted sm:px-2.5">
                            {p.strikeRate.toFixed(1)}
                          </td>
                          <td className="hidden px-2.5 py-2.5 text-right tabular-nums text-kb-muted sm:table-cell">
                            {p.battingAvg.toFixed(2)}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 pr-3 pl-1 text-right sm:px-3">
                        <span className="inline-flex rounded-full bg-kb-surface px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-kb-primary">
                          {p.performanceScore}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </main>
  )
}
