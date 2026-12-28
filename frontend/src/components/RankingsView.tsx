'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  Award,
  Info,
  RefreshCw,
  Search,
  Trophy,
  X,
} from 'lucide-react'
import { ApiClientError, getCricketPlayerRankings, getCricketRankings } from '@/lib/api'
import { formatIstDateTime } from '@/lib/cricket-format'
import type { PlayerRankingsResponse, RankingGroupDto } from '@/lib/types'
import { TeamLogo } from './MatchCards'
import { PageHero } from './PageHero'
import { PlayerAvatar } from './TeamDetailView'

const TEAM_FORMATS = ['TEST', 'ODI', 'T20I'] as const
const PLAYER_FORMATS = ['T20I', 'ODI', 'T20', 'Test'] as const
const GENDERS = ['men', 'women'] as const

type MainTab = 'teams' | 'players'
type PlayerCategory = 'batting' | 'bowling' | 'allRounders'
type PlayerSortKey = 'rank' | 'runs' | 'wickets' | 'strikeRate' | 'economy' | 'performanceScore'

function podiumAccent(pos: number): { ring: string; badge: string } {
  if (pos === 1) {
    return {
      ring: 'border-amber-300/90 bg-gradient-to-br from-amber-50/90 to-white dark:border-amber-700/70 dark:from-amber-950/35 dark:to-kb-card',
      badge: 'bg-amber-400 text-amber-950',
    }
  }
  if (pos === 2) {
    return {
      ring: 'border-slate-300 bg-gradient-to-br from-slate-50 to-white dark:border-slate-600 dark:from-slate-800/40 dark:to-kb-card',
      badge: 'bg-slate-300 text-slate-900 dark:bg-slate-500 dark:text-white',
    }
  }
  return {
    ring: 'border-orange-200 bg-gradient-to-br from-orange-50/70 to-white dark:border-orange-800/60 dark:from-orange-950/25 dark:to-kb-card',
    badge: 'bg-orange-300 text-orange-950',
  }
}

export function RankingsView() {
  const [mainTab, setMainTab] = useState<MainTab>('teams')

  // Team rankings state
  const [groups, setGroups] = useState<RankingGroupDto[]>([])
  const [gender, setGender] = useState<'men' | 'women'>('men')
  const [format, setFormat] = useState<'TEST' | 'ODI' | 'T20I'>('T20I')
  const [teamSearch, setTeamSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Player performance rankings state
  const [playerGender, setPlayerGender] = useState<'men' | 'women'>('men')
  const [selectedTeamId, setSelectedTeamId] = useState<string>('10') // India default
  const [playerFormat, setPlayerFormat] = useState<string>('T20I')
  const [playerCat, setPlayerCat] = useState<PlayerCategory>('batting')
  const [playerSearch, setPlayerSearch] = useState('')
  const [playerSortKey, setPlayerSortKey] = useState<PlayerSortKey>('rank')
  const [playerSortDesc, setPlayerSortDesc] = useState(false)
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
      setPlayerSortKey('rank')
      setPlayerSortDesc(false)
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
  const uniqueTeams = useMemo(
    () =>
      activeGroup
        ? Array.from(new Map(activeGroup.teams.map((t) => [t.teamId, t])).values())
        : [],
    [activeGroup],
  )

  const filteredTeams = useMemo(() => {
    const q = teamSearch.trim().toLowerCase()
    if (!q) return uniqueTeams
    return uniqueTeams.filter((t) => `${t.name} ${t.code}`.toLowerCase().includes(q))
  }, [uniqueTeams, teamSearch])

  const maxRating = useMemo(
    () => Math.max(1, ...uniqueTeams.map((t) => t.rating)),
    [uniqueTeams],
  )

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
    setPlayerSearch('')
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

  const rawPlayerRows = useMemo(
    () =>
      playerData
        ? playerCat === 'batting'
          ? playerData.batting
          : playerCat === 'bowling'
            ? playerData.bowling
            : playerData.allRounders
        : [],
    [playerData, playerCat],
  )

  const handlePlayerSort = (key: PlayerSortKey) => {
    if (playerSortKey === key) {
      setPlayerSortDesc((d) => !d)
    } else {
      setPlayerSortKey(key)
      setPlayerSortDesc(key !== 'rank' && key !== 'economy')
    }
  }

  const playerRows = useMemo(() => {
    const q = playerSearch.trim().toLowerCase()
    const list = q
      ? rawPlayerRows.filter((p) => p.name.toLowerCase().includes(q))
      : [...rawPlayerRows]
    list.sort((a, b) => {
      const diff = a[playerSortKey] - b[playerSortKey]
      return playerSortDesc ? -diff : diff
    })
    return list
  }, [rawPlayerRows, playerSearch, playerSortKey, playerSortDesc])

  const maxPerfScore = useMemo(
    () => Math.max(1, ...rawPlayerRows.map((p) => p.performanceScore)),
    [rawPlayerRows],
  )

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

  const isBusy = mainTab === 'teams' ? loading : loadingPlayers

  return (
    <main
      id="main-content"
      className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-3 py-4 sm:px-4 sm:py-5"
    >
      <PageHero
        eyebrow="Official ICC & Career Stats"
        eyebrowIcon={<Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />}
        title="Rankings"
        subtitle="Explore official ICC team standings and computed player career rankings by country and format."
        actions={
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void (mainTab === 'teams' ? loadTeams() : loadPlayers())}
            aria-label="Refresh rankings"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#0b2545] shadow-sm transition hover:bg-sky-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        }
        stats={[
          {
            label: mainTab === 'teams' ? 'Teams Ranked' : 'Players Ranked',
            value: isBusy
              ? '—'
              : mainTab === 'teams'
                ? `${uniqueTeams.length}`
                : `${rawPlayerRows.length}`,
          },
          {
            label: 'Category',
            value: mainTab === 'teams' ? (gender === 'men' ? "Men's" : "Women's") : playerGender === 'men' ? "Men's" : "Women's",
          },
          {
            label: 'Format',
            value: mainTab === 'teams' ? format : playerFormat,
          },
        ]}
      />

      {/* Main mode switcher */}
      <div
        role="tablist"
        aria-label="Ranking type"
        className="grid w-full grid-cols-2 rounded-2xl border border-kb-border bg-kb-card p-1 shadow-2xs sm:inline-flex sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'teams'}
          onClick={() => setMainTab('teams')}
          className={`min-h-[42px] rounded-xl px-5 text-xs font-extrabold uppercase tracking-wide transition-all ${
            mainTab === 'teams'
              ? 'bg-gradient-to-r from-[#0e5aa7] to-[#1677C8] text-white shadow-xs'
              : 'text-kb-muted hover:text-kb-text'
          }`}
        >
          Team Rankings
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mainTab === 'players'}
          onClick={() => setMainTab('players')}
          className={`min-h-[42px] rounded-xl px-5 text-xs font-extrabold uppercase tracking-wide transition-all ${
            mainTab === 'players'
              ? 'bg-gradient-to-r from-[#0e5aa7] to-[#1677C8] text-white shadow-xs'
              : 'text-kb-muted hover:text-kb-text'
          }`}
        >
          Player Rankings
        </button>
      </div>

      {mainTab === 'teams' ? (
        <>
          {/* Team ranking filters */}
          <section
            aria-label="Filter team rankings"
            className="flex flex-col gap-3 rounded-2xl border border-kb-border bg-kb-card p-3.5 shadow-2xs md:flex-row md:items-center md:justify-between"
          >
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex rounded-xl border border-kb-border bg-kb-surface/60 p-1"
                role="group"
                aria-label="Gender"
              >
                {GENDERS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={gender === g}
                    onClick={() => setGender(g)}
                    className={`min-h-[34px] rounded-lg px-4 text-xs font-bold capitalize transition-all ${
                      gender === g
                        ? 'bg-[#1677C8] text-white shadow-xs'
                        : 'text-kb-muted hover:text-kb-text'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>

              <div
                className="inline-flex rounded-xl border border-kb-border bg-kb-surface/60 p-1"
                role="group"
                aria-label="Format"
              >
                {TEAM_FORMATS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={format === f}
                    onClick={() => setFormat(f)}
                    className={`min-h-[34px] rounded-lg px-3.5 text-xs font-bold transition-all ${
                      format === f
                        ? 'bg-[#1677C8] text-white shadow-xs'
                        : 'text-kb-muted hover:text-kb-text'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative md:w-60">
              <label htmlFor="team-ranking-search" className="sr-only">
                Search team
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-kb-muted"
                aria-hidden="true"
              />
              <input
                id="team-ranking-search"
                type="search"
                value={teamSearch}
                onChange={(e) => setTeamSearch(e.target.value)}
                placeholder="Search country…"
                className="min-h-[40px] w-full rounded-xl border border-kb-border bg-kb-bg pr-8 pl-9 text-sm text-kb-text placeholder:text-kb-muted transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
              />
              {teamSearch ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setTeamSearch('')}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-kb-muted hover:bg-kb-surface"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </section>

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          {loading ? (
            <div
              className="h-64 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60"
              role="status"
              aria-label="Loading rankings"
            />
          ) : uniqueTeams.length === 0 ? (
            <div className="rounded-2xl border border-kb-border bg-kb-card p-8 text-center">
              <p className="text-sm font-bold text-kb-text">
                No {gender}&rsquo;s {format} rankings published
              </p>
              <p className="mt-1 text-xs text-kb-muted">
                Select another format or category to view official ICC team standings.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top 3 Podium spotlight */}
              {!teamSearch.trim() && uniqueTeams.length >= 3 ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  {uniqueTeams.slice(0, 3).map((t) => {
                    const accent = podiumAccent(t.position)
                    return (
                      <div
                        key={`podium-${t.teamId}`}
                        className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 shadow-2xs ${accent.ring}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${accent.badge}`}
                          >
                            #{t.position}
                          </span>
                          <span className="text-right">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted">
                              Rating
                            </span>
                            <span className="text-xl font-extrabold tabular-nums text-kb-text">
                              {t.rating}
                            </span>
                          </span>
                        </div>
                        <Link
                          href={`/team?id=${t.teamId}`}
                          className="flex items-center gap-2.5 text-sm font-extrabold text-kb-text hover:text-kb-primary"
                        >
                          <TeamLogo name={t.name} code={t.code} imagePath={t.imagePath} />
                          <span className="truncate">{t.name}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => openCountryPlayers(t.teamId, format)}
                          className="inline-flex min-h-[34px] items-center justify-between rounded-xl border border-kb-border/80 bg-kb-card px-3 text-[11px] font-bold text-kb-primary transition hover:bg-[#1677C8] hover:text-white"
                        >
                          <span>View Player Rankings</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              ) : null}

              <div className="overflow-hidden rounded-2xl border border-kb-border bg-kb-card shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-kb-border bg-gradient-to-r from-[#0b2545] to-[#123866] px-4 py-3 text-white">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider">
                    {gender === 'men' ? "Men's" : "Women's"} {format} Rankings ({filteredTeams.length})
                  </h2>
                  {activeGroup?.updatedAt ? (
                    <span className="text-[10px] font-medium text-sky-200/90">
                      {formatIstDateTime(activeGroup.updatedAt)}
                    </span>
                  ) : null}
                </div>
                <table className="w-full table-fixed border-collapse text-left sm:table-auto">
                  <thead className="border-b border-kb-border bg-kb-surface/50 text-[10px] font-bold uppercase tracking-wider text-kb-muted sm:text-[11px]">
                    <tr>
                      <th scope="col" className="w-[12%] py-2.5 pr-1 pl-3 sm:w-14 sm:px-3">Rank</th>
                      <th scope="col" className="w-[40%] px-1 py-2.5 sm:w-auto sm:px-3">Team</th>
                      <th scope="col" className="w-[18%] px-1 py-2.5 text-right sm:w-auto sm:px-3">Rating</th>
                      <th scope="col" className="hidden px-3 py-2.5 text-right sm:table-cell">Points</th>
                      <th scope="col" className="w-[30%] py-2.5 pr-3 pl-1 text-right sm:w-auto sm:px-3">Players</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-kb-border/80 text-xs sm:text-sm">
                    {filteredTeams.map((t) => (
                      <tr key={t.teamId} className="transition-colors hover:bg-kb-surface/50">
                        <td className="py-3 pr-1 pl-3 font-extrabold tabular-nums text-kb-primary sm:px-3">
                          {t.position}
                        </td>
                        <td className="px-1 py-3 sm:px-3">
                          <Link
                            href={`/team?id=${t.teamId}`}
                            className="flex min-w-0 items-center gap-2.5 font-bold text-kb-text hover:text-kb-primary"
                          >
                            <TeamLogo name={t.name} code={t.code} imagePath={t.imagePath} />
                            <span className="truncate">{t.name}</span>
                          </Link>
                        </td>
                        <td className="px-1 py-3 text-right sm:px-3">
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-extrabold tabular-nums text-kb-text">
                              {t.rating}
                            </span>
                            <span className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-kb-surface sm:block">
                              <span
                                className="block h-full rounded-full bg-gradient-to-r from-[#0e5aa7] to-[#38bdf8]"
                                style={{ width: `${Math.round((t.rating / maxRating) * 100)}%` }}
                              />
                            </span>
                          </div>
                        </td>
                        <td className="hidden px-3 py-3 text-right tabular-nums text-kb-muted sm:table-cell">
                          {t.points}
                        </td>
                        <td className="py-3 pr-3 pl-1 text-right sm:px-3">
                          <button
                            type="button"
                            onClick={() => openCountryPlayers(t.teamId, format)}
                            className="inline-flex min-h-[32px] items-center rounded-lg border border-kb-border bg-kb-surface px-2.5 text-[11px] font-bold whitespace-nowrap text-kb-primary transition hover:bg-[#1677C8] hover:text-white"
                          >
                            Rank Players
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Honest transparency banner */}
          <div className="flex items-start gap-2.5 rounded-2xl border border-kb-border bg-kb-card p-3.5 text-xs text-kb-text shadow-2xs">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-kb-primary" aria-hidden="true" />
            <span>
              <strong>Transparent note:</strong> Sportmonks v2.0 does not publish official ICC
              player rating points.{' '}
              {playerGender === 'women'
                ? "Women's rankings are computed strictly from real Sportmonks country women's player career statistics (runs, wickets, averages, strike rate, economy, 50s/100s/5Ws) because Sportmonks v2.0 does not expose women's season squads."
                : 'Players below are ranked strictly from real Sportmonks career statistics (runs, wickets, averages, strike rate, economy, 50s/100s/5Ws) with a computed Performance Score (Score).'}
            </span>
          </div>

          {/* Player ranking filters */}
          <section
            aria-label="Filter player rankings"
            className="space-y-3 rounded-2xl border border-kb-border bg-kb-card p-3.5 shadow-2xs sm:p-4"
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="min-w-0">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted">
                  Category
                </span>
                <div
                  className="mt-1 grid grid-cols-2 gap-1 rounded-xl border border-kb-border bg-kb-surface/60 p-1"
                  role="group"
                  aria-label="Player gender"
                >
                  {GENDERS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      aria-pressed={playerGender === g}
                      onClick={() => switchPlayerGender(g)}
                      className={`min-h-[34px] rounded-lg text-xs font-bold capitalize transition-all ${
                        playerGender === g
                          ? 'bg-[#1677C8] text-white shadow-xs'
                          : 'text-kb-muted hover:text-kb-text'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="ranking-country"
                  className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
                >
                  Country
                </label>
                <select
                  id="ranking-country"
                  value={selectedTeamId}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg px-3 text-sm font-semibold text-kb-text transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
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
                <span className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted">
                  Format
                </span>
                <div className="mt-1 grid grid-cols-4 gap-1 rounded-xl border border-kb-border bg-kb-surface/60 p-1">
                  {PLAYER_FORMATS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={playerFormat === f}
                      onClick={() => setPlayerFormat(f)}
                      className={`min-h-[34px] rounded-lg text-xs font-bold transition-all ${
                        playerFormat === f
                          ? 'bg-[#1677C8] text-white shadow-xs'
                          : 'text-kb-muted hover:text-kb-text'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div
                className="grid flex-1 grid-cols-3 gap-1 rounded-xl border border-kb-border bg-kb-surface/60 p-1"
                role="group"
                aria-label="Player category"
              >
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
                    onClick={() => {
                      setPlayerCat(c.id)
                      setPlayerSortKey('rank')
                      setPlayerSortDesc(false)
                    }}
                    className={`min-h-[36px] rounded-lg text-xs font-bold transition-all ${
                      playerCat === c.id
                        ? 'bg-[#1677C8] text-white shadow-xs'
                        : 'text-kb-muted hover:text-kb-text'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-56">
                <label htmlFor="player-ranking-search" className="sr-only">
                  Search player
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-kb-muted"
                  aria-hidden="true"
                />
                <input
                  id="player-ranking-search"
                  type="search"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder="Search player…"
                  className="min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg pr-8 pl-9 text-sm text-kb-text placeholder:text-kb-muted transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
                />
                {playerSearch ? (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setPlayerSearch('')}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-kb-muted hover:bg-kb-surface"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          {playerError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{playerError}</span>
            </div>
          ) : null}

          {loadingPlayers ? (
            <div
              className="h-64 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60"
              role="status"
              aria-label="Loading player performance rankings"
            />
          ) : playerRows.length === 0 ? (
            <div className="rounded-2xl border border-kb-border bg-kb-card p-8 text-center">
              <p className="text-sm font-bold text-kb-text">
                No {playerFormat} career stats found for this squad
              </p>
              <p className="mt-1 text-xs text-kb-muted">
                Try switching format (e.g., T20I or T20) or choosing another country from the T20I
                season.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Top 3 Player Podium */}
              {!playerSearch.trim() && rawPlayerRows.length >= 3 ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  {rawPlayerRows.slice(0, 3).map((p) => {
                    const accent = podiumAccent(p.rank)
                    return (
                      <Link
                        key={`p-podium-${p.playerId}`}
                        href={`/player?id=${p.playerId}`}
                        className={`group flex flex-col justify-between gap-3 rounded-2xl border p-4 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${accent.ring}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-extrabold ${accent.badge}`}
                          >
                            #{p.rank}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-kb-card px-2.5 py-0.5 text-xs font-extrabold tabular-nums text-kb-primary ring-1 ring-kb-border/80">
                            <Award className="h-3 w-3" aria-hidden="true" />
                            {p.performanceScore}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar name={p.name} imagePath={p.imagePath} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-extrabold text-kb-text group-hover:text-kb-primary">
                              {p.name}
                            </p>
                            <p className="text-[11px] font-medium text-kb-muted">
                              {playerCat === 'bowling'
                                ? `${p.wickets} wkts · Econ ${p.economy.toFixed(2)}`
                                : playerCat === 'allRounders'
                                  ? `${p.runs} runs · ${p.wickets} wkts`
                                  : `${p.runs} runs · SR ${p.strikeRate.toFixed(1)}`}
                            </p>
                          </div>
                        </div>
                      </Link>
                    )
                  })}
                </div>
              ) : null}

              <div className="overflow-hidden rounded-2xl border border-kb-border bg-kb-card shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-kb-border bg-gradient-to-r from-[#0b2545] to-[#123866] px-4 py-3 text-white">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider">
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
                  <span className="text-[10px] font-medium text-sky-200/90">
                    Click column headers to sort
                  </span>
                </div>

                <table className="w-full table-fixed border-collapse text-left sm:table-auto">
                  <thead className="border-b border-kb-border bg-kb-surface/50 text-[10px] font-bold uppercase tracking-wider text-kb-muted sm:text-[11px]">
                    <tr>
                      <th scope="col" className="w-[11%] py-2.5 pr-1 pl-3 sm:w-14 sm:px-3">
                        <button
                          type="button"
                          onClick={() => handlePlayerSort('rank')}
                          className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                        >
                          #
                          <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </button>
                      </th>
                      <th scope="col" className="w-[39%] px-1 py-2.5 sm:w-auto sm:px-3">Player</th>
                      {playerCat === 'bowling' ? (
                        <>
                          <th scope="col" className="w-[13%] px-1 py-2.5 text-right sm:w-auto sm:px-2.5">
                            <button
                              type="button"
                              onClick={() => handlePlayerSort('wickets')}
                              className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                            >
                              Wkts
                            </button>
                          </th>
                          <th scope="col" className="w-[13%] px-1 py-2.5 text-right sm:w-auto sm:px-2.5">
                            <button
                              type="button"
                              onClick={() => handlePlayerSort('economy')}
                              className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                            >
                              Econ
                            </button>
                          </th>
                          <th scope="col" className="hidden px-2.5 py-2.5 text-right sm:table-cell">Avg</th>
                        </>
                      ) : playerCat === 'allRounders' ? (
                        <>
                          <th scope="col" className="w-[13%] px-1 py-2.5 text-right sm:w-auto sm:px-2.5">
                            <button
                              type="button"
                              onClick={() => handlePlayerSort('runs')}
                              className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                            >
                              Runs
                            </button>
                          </th>
                          <th scope="col" className="w-[13%] px-1 py-2.5 text-right sm:w-auto sm:px-2.5">
                            <button
                              type="button"
                              onClick={() => handlePlayerSort('wickets')}
                              className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                            >
                              Wkts
                            </button>
                          </th>
                          <th scope="col" className="hidden px-2.5 py-2.5 text-right sm:table-cell">Mat</th>
                        </>
                      ) : (
                        <>
                          <th scope="col" className="w-[13%] px-1 py-2.5 text-right sm:w-auto sm:px-2.5">
                            <button
                              type="button"
                              onClick={() => handlePlayerSort('runs')}
                              className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                            >
                              Runs
                            </button>
                          </th>
                          <th scope="col" className="w-[13%] px-1 py-2.5 text-right sm:w-auto sm:px-2.5">
                            <button
                              type="button"
                              onClick={() => handlePlayerSort('strikeRate')}
                              className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                            >
                              SR
                            </button>
                          </th>
                          <th scope="col" className="hidden px-2.5 py-2.5 text-right sm:table-cell">Avg</th>
                        </>
                      )}
                      <th scope="col" className="w-[24%] py-2.5 pr-3 pl-1 text-right sm:w-auto sm:px-3">
                        <button
                          type="button"
                          onClick={() => handlePlayerSort('performanceScore')}
                          className="inline-flex items-center gap-0.5 hover:text-kb-primary"
                        >
                          Score
                          <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-kb-border/80 text-xs sm:text-sm">
                    {playerRows.map((p) => (
                      <tr key={p.playerId} className="transition-colors hover:bg-kb-surface/50">
                        <td className="py-3 pr-1 pl-3 font-extrabold tabular-nums text-kb-primary sm:px-3">
                          {p.rank}
                        </td>
                        <td className="px-1 py-3 sm:px-3">
                          <Link
                            href={`/player?id=${p.playerId}`}
                            className="flex min-w-0 items-center gap-2.5 font-bold text-kb-text hover:text-kb-primary"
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
                            <td className="px-1 py-3 text-right font-extrabold tabular-nums text-kb-text sm:px-2.5">
                              {p.wickets}
                            </td>
                            <td className="px-1 py-3 text-right tabular-nums text-kb-muted sm:px-2.5">
                              {p.economy.toFixed(2)}
                            </td>
                            <td className="hidden px-2.5 py-3 text-right tabular-nums text-kb-muted sm:table-cell">
                              {p.bowlingAvg.toFixed(2)}
                            </td>
                          </>
                        ) : playerCat === 'allRounders' ? (
                          <>
                            <td className="px-1 py-3 text-right font-extrabold tabular-nums text-kb-text sm:px-2.5">
                              {p.runs}
                            </td>
                            <td className="px-1 py-3 text-right font-extrabold tabular-nums text-kb-primary sm:px-2.5">
                              {p.wickets}
                            </td>
                            <td className="hidden px-2.5 py-3 text-right tabular-nums text-kb-muted sm:table-cell">
                              {p.matches}
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-1 py-3 text-right font-extrabold tabular-nums text-kb-text sm:px-2.5">
                              {p.runs}
                            </td>
                            <td className="px-1 py-3 text-right tabular-nums text-kb-muted sm:px-2.5">
                              {p.strikeRate.toFixed(1)}
                            </td>
                            <td className="hidden px-2.5 py-3 text-right tabular-nums text-kb-muted sm:table-cell">
                              {p.battingAvg.toFixed(2)}
                            </td>
                          </>
                        )}
                        <td className="py-3 pr-3 pl-1 text-right sm:px-3">
                          <div className="flex flex-col items-end gap-1">
                            <span className="inline-flex rounded-full bg-kb-surface px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-kb-primary">
                              {p.performanceScore}
                            </span>
                            <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-kb-surface sm:block">
                              <span
                                className="block h-full rounded-full bg-gradient-to-r from-[#0e5aa7] to-[#38bdf8]"
                                style={{
                                  width: `${Math.round((p.performanceScore / maxPerfScore) * 100)}%`,
                                }}
                              />
                            </span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </main>
  )
}
