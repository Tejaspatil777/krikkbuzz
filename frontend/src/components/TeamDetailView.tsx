'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, ArrowLeft, RefreshCw } from 'lucide-react'
import {
  ApiClientError,
  getCricketRankings,
  getCricketSeries,
  getCricketTeamSquad,
  getCricketTeams,
} from '@/lib/api'
import type { LeagueDto, SquadPlayerDto, TeamDto } from '@/lib/types'
import { TeamLogo } from './MatchCards'

export function PlayerAvatar({
  name,
  imagePath,
  size = 'md',
}: {
  name: string
  imagePath: string | null
  size?: 'md' | 'lg'
}) {
  const [broken, setBroken] = useState(false)
  const isPlaceholder = !imagePath || imagePath.includes('placeholder')
  const cls = size === 'lg' ? 'h-20 w-20 text-xl' : 'h-10 w-10 text-xs'

  if (!isPlaceholder && !broken && imagePath) {
    return (
      <img
        src={imagePath}
        alt={name}
        loading="lazy"
        onError={() => setBroken(true)}
        className={`${cls} shrink-0 rounded-full border border-kb-border bg-kb-surface object-cover object-top`}
      />
    )
  }

  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] ?? '')
    .join('')
    .toUpperCase()
  return (
    <span
      aria-hidden="true"
      className={`${cls} inline-flex shrink-0 items-center justify-center rounded-full border border-kb-border bg-kb-surface font-extrabold text-kb-primary`}
    >
      {initials || '?'}
    </span>
  )
}

function roleGroup(position: string | null): 'Batters' | 'Wicketkeepers' | 'All-rounders' | 'Bowlers' | 'Others' {
  const p = (position ?? '').toLowerCase()
  if (p.includes('wicket')) return 'Wicketkeepers'
  if (p.includes('allround') || p.includes('all-round')) return 'All-rounders'
  if (p.includes('bowl')) return 'Bowlers'
  if (p.includes('bat')) return 'Batters'
  return 'Others'
}

const ROLE_ORDER = ['Batters', 'Wicketkeepers', 'All-rounders', 'Bowlers', 'Others'] as const

export function TeamDetailView({ teamId }: { teamId: string | null }) {
  const [team, setTeam] = useState<TeamDto | null>(null)
  const [leagues, setLeagues] = useState<LeagueDto[]>([])
  const [seasonId, setSeasonId] = useState<string>('1715')
  const [squad, setSquad] = useState<SquadPlayerDto[]>([])
  const [loading, setLoading] = useState(Boolean(teamId))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!teamId || !/^\d+$/.test(teamId)) return
    const idNum = Number(teamId)
    void Promise.allSettled([
      getCricketTeams(),
      getCricketSeries(),
      getCricketRankings(),
    ]).then(([teamsRes, seriesRes, rankingsRes]) => {
      let found: TeamDto | null = null
      if (teamsRes.status === 'fulfilled') {
        found = teamsRes.value.teams.find((t) => t.id === idNum) ?? null
      }
      if (!found && rankingsRes.status === 'fulfilled') {
        for (const g of rankingsRes.value.rankings) {
          const ranked = g.teams.find((t) => t.teamId === idNum)
          if (ranked) {
            found = {
              id: ranked.teamId,
              name: ranked.name,
              code: ranked.code,
              imagePath: ranked.imagePath,
              nationalTeam: true,
              countryId: null,
            }
            break
          }
        }
      }
      setTeam(found)
      if (seriesRes.status === 'fulfilled') {
        const withSeason = seriesRes.value.series.filter((l) => l.seasonId !== null)
        setLeagues(withSeason)
      }
    })
  }, [teamId])

  const loadSquad = useCallback(async () => {
    if (!teamId || !/^\d+$/.test(teamId)) {
      setLoading(false)
      setError('Select a team from the Teams page to inspect its squad.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await getCricketTeamSquad(teamId, seasonId)
      const unique = Array.from(new Map(res.squad.map((p) => [p.id, p])).values())
      setSquad(unique)
      if (res.error) setError(res.error)
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to load squad for this season.')
    } finally {
      setLoading(false)
    }
  }, [teamId, seasonId])

  useEffect(() => {
    void loadSquad()
  }, [loadSquad])

  const grouped = useMemo(() => {
    const map = new Map<string, SquadPlayerDto[]>()
    for (const p of squad) {
      const g = roleGroup(p.position)
      const list = map.get(g)
      if (list) list.push(p)
      else map.set(g, [p])
    }
    return ROLE_ORDER.filter((g) => (map.get(g)?.length ?? 0) > 0).map((g) => ({
      role: g,
      players: map.get(g)!,
    }))
  }, [squad])

  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/teams"
          className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-semibold text-kb-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All Teams
        </Link>
        {teamId && /^\d+$/.test(teamId) ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSquad()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        ) : null}
      </div>

      {/* Team header */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-kb-border bg-kb-surface p-4 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <TeamLogo
            name={team?.name ?? 'Team'}
            code={team?.code ?? 'TM'}
            imagePath={team?.imagePath ?? null}
          />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-extrabold text-kb-text sm:text-2xl">
              {team?.name ?? `Team #${teamId ?? ''}`}
            </h1>
            <p className="text-xs text-kb-muted">
              {team ? `${team.code || '—'} · ${team.nationalTeam ? 'International' : 'League / Domestic'}` : 'Squad directory'}
            </p>
          </div>
        </div>

        {leagues.length > 0 ? (
          <div className="w-full sm:w-auto">
            <label htmlFor="team-season-select" className="block text-[10px] font-bold uppercase tracking-wide text-kb-muted">
              Season / Competition
            </label>
            <select
              id="team-season-select"
              value={seasonId}
              onChange={(e) => setSeasonId(e.target.value)}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text focus:border-kb-primary focus:outline-none sm:min-w-[210px] sm:text-sm"
            >
              {leagues.map((l) => (
                <option key={l.id} value={String(l.seasonId)}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </section>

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
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading squad">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-16 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60" />
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
          <p className="text-sm font-bold text-kb-text">No squad data for this season</p>
          <p className="mt-1 text-xs text-kb-muted">
            Try switching the Competition selector above (for example, Big Bash League or CSA T20 Challenge for league teams).
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map(({ role, players }) => (
            <section key={role} className="space-y-2.5">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-kb-text">
                {role} ({players.length})
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {players.map((p) => (
                  <Link
                    key={p.id}
                    href={`/player?id=${p.id}`}
                    className="flex items-center gap-3 rounded-xl border border-kb-border bg-kb-card p-3 shadow-xs transition-colors hover:border-kb-primary hover:bg-kb-surface/50"
                  >
                    <PlayerAvatar name={p.name} imagePath={p.imagePath} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-kb-text">{p.name}</p>
                      <p className="truncate text-[11px] text-kb-muted">
                        {[p.battingStyle, p.bowlingStyle].filter(Boolean).join(' · ') || p.position || 'Player'}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </main>
  )
}
