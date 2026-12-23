'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Info, Search } from 'lucide-react'
import {
  ApiClientError,
  getCricketRankings,
  getCricketSeries,
  getCricketTeamSquad,
  getCricketTeams,
} from '@/lib/api'
import type { LeagueDto, SquadPlayerDto, TeamDto } from '@/lib/types'
import { PlayerAvatar } from './TeamDetailView'

type GenderTab = 'men' | 'women'

export function PlayersView() {
  const [gender, setGender] = useState<GenderTab>('men')
  const [menTeams, setMenTeams] = useState<TeamDto[]>([])
  const [womenTeams, setWomenTeams] = useState<TeamDto[]>([])
  const [leagues, setLeagues] = useState<LeagueDto[]>([])
  const [teamId, setTeamId] = useState<string>('10') // India default
  const [seasonId, setSeasonId] = useState<string>('1715') // T20I default
  const [squad, setSquad] = useState<SquadPlayerDto[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void Promise.allSettled([
      getCricketTeams(),
      getCricketSeries(),
      getCricketRankings(),
    ]).then(([tRes, sRes, rRes]) => {
      if (tRes.status === 'fulfilled') setMenTeams(tRes.value.teams)
      if (sRes.status === 'fulfilled') {
        setLeagues(sRes.value.series.filter((l) => l.seasonId !== null))
      }
      if (rRes.status === 'fulfilled') {
        const wMap = new Map<number, TeamDto>()
        for (const g of rRes.value.rankings) {
          if (g.gender.toLowerCase() !== 'women') continue
          for (const t of g.teams) {
            if (!wMap.has(t.teamId)) {
              wMap.set(t.teamId, {
                id: t.teamId,
                name: t.name,
                code: t.code,
                imagePath: t.imagePath,
                nationalTeam: true,
                countryId: null,
              })
            }
          }
        }
        setWomenTeams(Array.from(wMap.values()).sort((a, b) => a.name.localeCompare(b.name)))
      }
    })
  }, [])

  const teams = gender === 'women' ? womenTeams : menTeams

  const switchGender = (next: GenderTab) => {
    if (next === gender) return
    setGender(next)
    setQuery('')
    if (next === 'women') {
      const preferred = womenTeams.find((t) => t.id === 78 || /^india\b/i.test(t.name))
      setTeamId(String(preferred?.id ?? womenTeams[0]?.id ?? 78))
    } else {
      const preferred = menTeams.find((t) => t.id === 10 || /^india\b/i.test(t.name))
      setTeamId(String(preferred?.id ?? menTeams[0]?.id ?? 10))
    }
  }

  const loadSquad = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getCricketTeamSquad(teamId, seasonId)
      const unique = Array.from(new Map(res.squad.map((p) => [p.id, p])).values())
      setSquad(unique)
      if (res.error) setError(res.error)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load players.')
    } finally {
      setLoading(false)
    }
  }, [teamId, seasonId])

  useEffect(() => {
    void loadSquad()
  }, [loadSquad])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return squad
    return squad.filter((p) =>
      `${p.name} ${p.position ?? ''} ${p.battingStyle ?? ''} ${p.bowlingStyle ?? ''}`
        .toLowerCase()
        .includes(q),
    )
  }, [squad, query])

  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-kb-text sm:text-2xl">Players</h1>
          <p className="mt-0.5 text-xs text-kb-muted sm:text-sm">
            Browse real men&rsquo;s and women&rsquo;s players and open full career profiles.
          </p>
        </div>

        <div
          role="group"
          aria-label="Player category"
          className="inline-flex rounded-xl border border-kb-border bg-kb-card p-1"
        >
          {(['men', 'women'] as const).map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={gender === g}
              onClick={() => switchGender(g)}
              className={`min-h-[36px] rounded-lg px-4 text-xs font-bold capitalize transition-colors ${
                gender === g ? 'bg-[#1677C8] text-white' : 'text-kb-muted hover:text-kb-text'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {gender === 'women' ? (
        <div className="flex items-start gap-2 rounded-xl border border-kb-border bg-kb-surface/60 p-3 text-xs text-kb-text">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-kb-primary" aria-hidden="true" />
          <span>
            Showing verified <strong>country women&rsquo;s player records</strong> from Sportmonks (season squads are not exposed for women&rsquo;s teams). Tap any player to view full bio and multi-format career stats.
          </span>
        </div>
      ) : null}

      <div className="space-y-2.5 rounded-2xl border border-kb-border bg-kb-surface/60 p-3">
        <div className={`grid gap-2 ${gender === 'women' ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <div className="min-w-0">
            <label htmlFor="players-team" className="block text-[10px] font-bold uppercase tracking-wide text-kb-muted">
              {gender === 'women' ? "Women's Team" : 'Team'}
            </label>
            <select
              id="players-team"
              value={teamId}
              onChange={(e) => setTeamId(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-card px-2 text-xs text-kb-text focus:border-kb-primary focus:outline-none sm:px-3 sm:text-sm"
            >
              {teams.length === 0 ? (
                <option value={gender === 'women' ? '78' : '10'}>
                  {gender === 'women' ? 'India W' : 'India'}
                </option>
              ) : null}
              {teams.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          {gender === 'men' ? (
            <div className="min-w-0">
              <label htmlFor="players-season" className="block text-[10px] font-bold uppercase tracking-wide text-kb-muted">
                Competition
              </label>
              <select
                id="players-season"
                value={seasonId}
                onChange={(e) => setSeasonId(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-card px-2 text-xs text-kb-text focus:border-kb-primary focus:outline-none sm:px-3 sm:text-sm"
              >
                {leagues.length === 0 ? <option value="1715">Twenty20 International</option> : null}
                {leagues.map((l) => (
                  <option key={l.id} value={String(l.seasonId)}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        <div className="relative">
          <label htmlFor="players-search" className="sr-only">
            Filter players
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-kb-muted"
            aria-hidden="true"
          />
          <input
            id="players-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by player name or role…"
            className="min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-card pr-3 pl-8 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
          />
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading players">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-16 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
          <p className="text-sm font-bold text-kb-text">No players found for this selection</p>
          <p className="mt-1 text-xs text-kb-muted">
            Switch the team or category above to load a different squad.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-kb-muted">
            Showing {filtered.length} {gender === 'women' ? 'women' : 'men'} players
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => (
              <Link
                key={p.id}
                href={`/player?id=${p.id}`}
                className="flex items-center gap-3 rounded-xl border border-kb-border bg-kb-card p-3 shadow-xs transition-colors hover:border-kb-primary hover:bg-kb-surface/50"
              >
                <PlayerAvatar name={p.name} imagePath={p.imagePath} />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-kb-text">{p.name}</p>
                  <p className="truncate text-[11px] text-kb-muted">
                    {[p.position, p.battingStyle, p.bowlingStyle].filter(Boolean).join(' · ') || 'Player'}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </main>
  )
}
