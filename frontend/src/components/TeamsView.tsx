'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, RefreshCw, Search } from 'lucide-react'
import { ApiClientError, getCricketRankings, getCricketTeams } from '@/lib/api'
import type { TeamDto } from '@/lib/types'
import { TeamLogo } from './MatchCards'

type TeamFilter = 'all' | 'national' | 'women' | 'club'
type DisplayTeam = TeamDto & { isWomen?: boolean }

export function TeamsView() {
  const [teams, setTeams] = useState<DisplayTeam[]>([])
  const [filter, setFilter] = useState<TeamFilter>('all')
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [tRes, rRes] = await Promise.allSettled([
        getCricketTeams(),
        getCricketRankings(),
      ])
      const map = new Map<number, DisplayTeam>()
      if (tRes.status === 'fulfilled') {
        for (const t of Array.isArray(tRes.value.teams) ? tRes.value.teams : []) {
          map.set(t.id, { ...t, isWomen: false })
        }
        if (tRes.value.error) setError(tRes.value.error)
      } else {
        setError(
          tRes.reason instanceof ApiClientError ? tRes.reason.message : 'Unable to load teams.',
        )
      }
      if (rRes.status === 'fulfilled' && Array.isArray(rRes.value.rankings)) {
        for (const g of rRes.value.rankings) {
          if (g.gender.toLowerCase() !== 'women') continue
          for (const t of g.teams) {
            if (!map.has(t.teamId)) {
              map.set(t.teamId, {
                id: t.teamId,
                name: t.name,
                code: t.code,
                imagePath: t.imagePath,
                nationalTeam: true,
                countryId: null,
                isWomen: true,
              })
            }
          }
        }
      }
      setTeams(Array.from(map.values()))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return teams.filter((t) => {
      if (filter === 'national' && !t.nationalTeam) return false
      if (filter === 'women' && !t.isWomen) return false
      if (filter === 'club' && t.nationalTeam) return false
      if (q && !`${t.name} ${t.code}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [teams, filter, query])

  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3 py-4 sm:space-y-5 sm:px-4 sm:py-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-kb-text sm:text-2xl">Teams</h1>
          <p className="mt-0.5 text-xs text-kb-muted sm:text-sm">
            Explore real men&rsquo;s, women&rsquo;s, international, and league teams with squads.
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          aria-label="Refresh teams"
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-2.5 rounded-2xl border border-kb-border bg-kb-surface/60 p-3">
        <div className="no-scrollbar flex snap-x gap-1.5 overflow-x-auto pb-0.5 touch-pan-x">
          {(
            [
              { value: 'all', label: 'All Teams' },
              { value: 'national', label: 'International' },
              { value: 'women', label: "Women's Teams" },
              { value: 'club', label: 'Leagues' },
            ] as const
          ).map((opt) => {
            const active = filter === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(opt.value)}
                className={`min-h-[36px] shrink-0 snap-start rounded-full border px-3 text-xs font-bold whitespace-nowrap transition-colors ${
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

        <div className="relative">
          <label htmlFor="teams-search" className="sr-only">
            Filter teams
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-kb-muted"
            aria-hidden="true"
          />
          <input
            id="teams-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search team name or code (e.g. India, IND-W)…"
            className="min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-card pr-3 pl-8 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
          />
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
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4" role="status" aria-label="Loading teams">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="h-16 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
          <p className="text-sm font-bold text-kb-text">No teams found</p>
          <p className="mt-1 text-xs text-kb-muted">Try another name or filter.</p>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-kb-muted">
            Showing {filtered.length} teams
          </p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map((team) => (
              <Link
                key={team.id}
                href={`/team?id=${team.id}`}
                className="flex items-center gap-2.5 rounded-xl border border-kb-border bg-kb-card p-3 shadow-xs transition-colors hover:border-kb-primary hover:bg-kb-surface/50"
              >
                <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-kb-text sm:text-sm">{team.name}</p>
                  <p className="text-[10px] font-medium text-kb-muted">
                    {team.code || '—'} ·{' '}
                    {team.isWomen ? 'Women' : team.nationalTeam ? 'Intl' : 'League'}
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
