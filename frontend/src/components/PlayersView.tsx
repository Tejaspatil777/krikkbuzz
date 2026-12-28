'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowRight, Info, Search, Users, X } from 'lucide-react'
import {
  ApiClientError,
  getCricketRankings,
  getCricketSeries,
  getCricketTeamSquad,
  getCricketTeams,
} from '@/lib/api'
import type { LeagueDto, SquadPlayerDto, TeamDto } from '@/lib/types'
import { PageHero } from './PageHero'
import { PlayerAvatar } from './TeamDetailView'

type GenderTab = 'men' | 'women'
type RoleFilter = 'All' | 'Batters' | 'Wicketkeepers' | 'All-rounders' | 'Bowlers'

const ROLE_FILTERS: RoleFilter[] = ['All', 'Batters', 'Wicketkeepers', 'All-rounders', 'Bowlers']

function classifyRole(position: string | null): Exclude<RoleFilter, 'All'> | 'Other' {
  const p = (position ?? '').toLowerCase()
  if (p.includes('wicket')) return 'Wicketkeepers'
  if (p.includes('allround') || p.includes('all-round')) return 'All-rounders'
  if (p.includes('bowl')) return 'Bowlers'
  if (p.includes('bat')) return 'Batters'
  return 'Other'
}

function roleBadge(position: string | null): { label: string; cls: string } {
  const role = classifyRole(position)
  if (role === 'Wicketkeepers') {
    return {
      label: 'WK',
      cls: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
    }
  }
  if (role === 'All-rounders') {
    return {
      label: 'AR',
      cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    }
  }
  if (role === 'Bowlers') {
    return {
      label: 'BOWL',
      cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    }
  }
  if (role === 'Batters') {
    return {
      label: 'BAT',
      cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
    }
  }
  return {
    label: 'PLR',
    cls: 'bg-kb-surface text-kb-muted',
  }
}

export function PlayersView() {
  const [gender, setGender] = useState<GenderTab>('men')
  const [menTeams, setMenTeams] = useState<TeamDto[]>([])
  const [womenTeams, setWomenTeams] = useState<TeamDto[]>([])
  const [leagues, setLeagues] = useState<LeagueDto[]>([])
  const [teamId, setTeamId] = useState<string>('10') // India default
  const [seasonId, setSeasonId] = useState<string>('1715') // T20I default
  const [squad, setSquad] = useState<SquadPlayerDto[]>([])
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('All')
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
    setRoleFilter('All')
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

  const roleCounts = useMemo(() => {
    const counts: Record<RoleFilter, number> = {
      All: squad.length,
      Batters: 0,
      Wicketkeepers: 0,
      'All-rounders': 0,
      Bowlers: 0,
    }
    for (const p of squad) {
      const r = classifyRole(p.position)
      if (r !== 'Other') counts[r] += 1
    }
    return counts
  }, [squad])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return squad.filter((p) => {
      if (roleFilter !== 'All' && classifyRole(p.position) !== roleFilter) return false
      if (!q) return true
      return `${p.name} ${p.position ?? ''} ${p.battingStyle ?? ''} ${p.bowlingStyle ?? ''}`
        .toLowerCase()
        .includes(q)
    })
  }, [squad, query, roleFilter])

  const activeTeamName =
    teams.find((t) => String(t.id) === teamId)?.name ?? (gender === 'women' ? 'India W' : 'India')
  const hasFilters = Boolean(query.trim() || roleFilter !== 'All')

  return (
    <main
      id="main-content"
      className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-4 sm:py-5"
    >
      <PageHero
        eyebrow="Squads & Career Profiles"
        eyebrowIcon={<Users className="h-3.5 w-3.5 text-sky-200" aria-hidden="true" />}
        title="Players"
        subtitle="Filter men's and women's squads by role, batting/bowling style, or name and open full career profiles."
        actions={
          <div
            role="group"
            aria-label="Player category"
            className="inline-flex rounded-xl border border-white/20 bg-white/10 p-1 backdrop-blur-sm"
          >
            {(['men', 'women'] as const).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={gender === g}
                onClick={() => switchGender(g)}
                className={`min-h-[36px] rounded-lg px-4 text-xs font-bold capitalize transition-all ${
                  gender === g
                    ? 'bg-white text-[#0b2545] shadow-xs'
                    : 'text-sky-100 hover:bg-white/10'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        }
        stats={[
          { label: 'Players', value: loading ? '—' : `${squad.length}` },
          { label: 'Category', value: gender === 'women' ? 'Women' : 'Men' },
          { label: 'Team', value: activeTeamName },
        ]}
      />

      {gender === 'women' ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-kb-border bg-kb-card p-3.5 text-xs text-kb-text shadow-2xs">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-kb-primary" aria-hidden="true" />
          <span>
            Showing verified <strong>country women&rsquo;s player records</strong> from Sportmonks
            (season squads are not exposed for women&rsquo;s teams). Tap any player to view full bio
            and multi-format career stats.
          </span>
        </div>
      ) : null}

      {/* Interactive Filter Card */}
      <section
        aria-label="Filter players"
        className="space-y-3 rounded-2xl border border-kb-border bg-kb-card p-3.5 shadow-2xs sm:p-4"
      >
        {/* Role filter pills with live counts */}
        <div
          className="no-scrollbar flex snap-x gap-1.5 overflow-x-auto pb-0.5 touch-pan-x sm:flex-wrap sm:overflow-visible"
          role="group"
          aria-label="Filter by player role"
        >
          {ROLE_FILTERS.map((role) => {
            const active = roleFilter === role
            return (
              <button
                key={role}
                type="button"
                aria-pressed={active}
                onClick={() => setRoleFilter(role)}
                className={`inline-flex min-h-[34px] shrink-0 snap-start items-center gap-1.5 rounded-full px-3 text-xs font-bold transition-all ${
                  active
                    ? 'bg-[#1677C8] text-white shadow-xs'
                    : 'border border-kb-border bg-kb-surface/60 text-kb-text hover:border-kb-primary/50 hover:bg-kb-surface'
                }`}
              >
                <span>{role}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-kb-card text-kb-muted'
                  }`}
                >
                  {roleCounts[role]}
                </span>
              </button>
            )
          })}
        </div>

        <div className={`grid gap-2.5 ${gender === 'women' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
          <div className="min-w-0">
            <label
              htmlFor="players-team"
              className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
            >
              {gender === 'women' ? "Women's Team" : 'Team'}
            </label>
            <select
              id="players-team"
              value={teamId}
              onChange={(e) => {
                setTeamId(e.target.value)
                setRoleFilter('All')
              }}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg px-3 text-sm text-kb-text transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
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
              <label
                htmlFor="players-season"
                className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
              >
                Competition
              </label>
              <select
                id="players-season"
                value={seasonId}
                onChange={(e) => setSeasonId(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-kb-border bg-kb-bg px-3 text-sm text-kb-text transition focus:border-[#1677C8] focus:ring-2 focus:ring-[#1677C8]/15 focus:outline-none"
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

          <div className="min-w-0">
            <label
              htmlFor="players-search"
              className="block text-[10px] font-bold uppercase tracking-wider text-kb-muted"
            >
              Search Player
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-kb-muted"
                aria-hidden="true"
              />
              <input
                id="players-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, role, or style…"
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
        </div>

        {hasFilters ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-kb-border/70 pt-2.5 text-xs">
            <span className="text-kb-muted">
              Showing {filtered.length} of {squad.length} players
            </span>
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setRoleFilter('All')
              }}
              className="inline-flex items-center gap-1 rounded-full bg-kb-surface px-2.5 py-1 text-xs font-bold text-kb-primary hover:bg-kb-border/50"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              Clear filters
            </button>
          </div>
        ) : null}
      </section>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading ? (
        <div
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label="Loading players"
        >
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className="h-[76px] animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-kb-border bg-kb-card p-8 text-center">
          <p className="text-sm font-bold text-kb-text">No players found for this selection</p>
          <p className="mt-1 text-xs text-kb-muted">
            Switch the team, role filter, or category above to load a different squad.
          </p>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                setRoleFilter('All')
              }}
              className="mt-3 inline-flex min-h-[38px] items-center rounded-xl bg-[#1677C8] px-4 text-xs font-bold text-white hover:bg-[#125F9E]"
            >
              Clear Filters
            </button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span aria-hidden="true" className="h-4 w-1 rounded-full bg-[#1677C8]" />
            <p className="text-xs font-extrabold uppercase tracking-wider text-kb-text">
              Showing {filtered.length} {gender === 'women' ? 'women' : 'men'} players
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((p) => {
              const badge = roleBadge(p.position)
              return (
                <Link
                  key={p.id}
                  href={`/player?id=${p.id}`}
                  className="group flex items-center justify-between gap-3 rounded-2xl border border-kb-border bg-kb-card p-3.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-kb-primary/60 hover:shadow-md"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <PlayerAvatar name={p.name} imagePath={p.imagePath} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-kb-text">{p.name}</p>
                        <span
                          className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-kb-muted">
                        {[p.position, p.battingStyle, p.bowlingStyle].filter(Boolean).join(' · ') ||
                          'Player'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-kb-primary transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              )
            })}
          </div>
        </div>
      )}
    </main>
  )
}
