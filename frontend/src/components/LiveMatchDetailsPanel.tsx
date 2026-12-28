'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Calendar, Clock, MapPin, RefreshCw, ShieldCheck } from 'lucide-react'
import {
  ApiClientError,
  getCricketLive,
  getCricketMatchDetail,
  getCricketResults,
  getCricketTeamSquad,
  getCricketUpcoming,
} from '@/lib/api'
import { formatCountdown, formatIstDateTime } from '@/lib/cricket-format'
import type {
  RealFixtureDetailDto,
  RealFixtureSummaryDto,
  SquadPlayerDto,
} from '@/lib/types'
import { TeamLogo } from './MatchCards'
import { PlayingXiPanel, ScorecardTables } from './ScorecardTables'
import { PlayerAvatar } from './TeamDetailView'

type ViewTab = 'scorecard' | 'xi' | 'squads'

const ROLE_ORDER = ['Batters', 'Wicketkeepers', 'All-rounders', 'Bowlers', 'Others'] as const

function squadRoleGroup(
  position: string | null,
): (typeof ROLE_ORDER)[number] {
  const p = (position ?? '').toLowerCase()
  if (p.includes('wicket')) return 'Wicketkeepers'
  if (p.includes('allround') || p.includes('all-round')) return 'All-rounders'
  if (p.includes('bowl')) return 'Bowlers'
  if (p.includes('bat')) return 'Batters'
  return 'Others'
}

export function LiveMatchDetailsPanel({
  externalMatchId,
  onSelectedIdChange,
}: {
  externalMatchId?: number | null
  onSelectedIdChange?: (id: number) => void
} = {}) {
  const [matches, setMatches] = useState<RealFixtureSummaryDto[]>([])
  const [internalId, setInternalId] = useState<number | null>(null)
  const selectedId = externalMatchId ?? internalId
  const setSelectedId = useCallback(
    (id: number) => {
      setInternalId(id)
      onSelectedIdChange?.(id)
    },
    [onSelectedIdChange],
  )
  const [detail, setDetail] = useState<RealFixtureDetailDto | null>(null)
  const [localSquad, setLocalSquad] = useState<SquadPlayerDto[]>([])
  const [visitorSquad, setVisitorSquad] = useState<SquadPlayerDto[]>([])
  const [viewTab, setViewTab] = useState<ViewTab>('scorecard')
  const [loading, setLoading] = useState(true)
  const [loadingSquads, setLoadingSquads] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 60_000)
    return () => clearInterval(tick)
  }, [])

  // Load live + upcoming + recent matches so any upcoming match clicked in the schedule shows both rival squads, XI & scorecard.
  useEffect(() => {
    let cancelled = false
    void Promise.allSettled([
      getCricketLive(),
      getCricketUpcoming({ limit: 15 }),
      getCricketResults({ limit: 8 }),
    ]).then(([liveRes, upRes, resRes]) => {
      if (cancelled) return
      const combined: RealFixtureSummaryDto[] = []
      const pushUnique = (list: RealFixtureSummaryDto[]) => {
        for (const m of list) {
          if (!combined.some((x) => x.id === m.id)) combined.push(m)
        }
      }
      if (liveRes.status === 'fulfilled') pushUnique(liveRes.value.matches)
      if (upRes.status === 'fulfilled') pushUnique(upRes.value.matches)
      if (resRes.status === 'fulfilled') pushUnique(resRes.value.matches)
      setMatches(combined)
      if (externalMatchId == null && combined.length > 0) {
        const preferred =
          combined.find((m) => m.live) ??
          combined.find((m) => m.isIndiaRelated) ??
          combined[0]
        setSelectedId(preferred.id)
      } else if (combined.length === 0) {
        setLoading(false)
      }
    })
    return () => {
      cancelled = true
    }
  }, [externalMatchId, setSelectedId])

  const loadDetailAndSquads = useCallback(async (id: number) => {
    setLoading(true)
    setError(null)
    try {
      const d = await getCricketMatchDetail(id)
      setDetail(d)
      // Automatically open Both Squads / Playing XI for upcoming matches that don't have a scorecard yet
      if (d.batting.length === 0 && d.scoreboards.length === 0) {
        setViewTab(d.lineup.length > 0 ? 'xi' : 'squads')
      } else {
        setViewTab('scorecard')
      }
      const seasonId = d.seasonId ?? 1715
      setLoadingSquads(true)
      const [s1, s2] = await Promise.allSettled([
        getCricketTeamSquad(d.localTeam.id, seasonId),
        getCricketTeamSquad(d.visitorTeam.id, seasonId),
      ])
      setLocalSquad(
        s1.status === 'fulfilled' && Array.isArray(s1.value.squad)
          ? Array.from(new Map(s1.value.squad.map((p) => [p.id, p])).values())
          : [],
      )
      setVisitorSquad(
        s2.status === 'fulfilled' && Array.isArray(s2.value.squad)
          ? Array.from(new Map(s2.value.squad.map((p) => [p.id, p])).values())
          : [],
      )
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load match scorecard & squads.',
      )
    } finally {
      setLoading(false)
      setLoadingSquads(false)
    }
  }, [])

  useEffect(() => {
    if (selectedId !== null) {
      void loadDetailAndSquads(selectedId)
    }
  }, [selectedId, loadDetailAndSquads])

  const teamSquadPairs = useMemo(
    () =>
      detail
        ? [
            { team: detail.localTeam, squad: localSquad },
            { team: detail.visitorTeam, squad: visitorSquad },
          ]
        : [],
    [detail, localSquad, visitorSquad],
  )

  return (
    <section
      id="live-match-details-panel"
      aria-labelledby="live-match-details-heading"
      className="scroll-mt-24 space-y-3 rounded-2xl border border-kb-border bg-kb-card p-3 shadow-xs sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            id="live-match-details-heading"
            className="text-sm font-extrabold uppercase tracking-wide text-kb-text"
          >
            Scorecard, Playing XI &amp; Both Squads
          </h2>
          <p className="text-[11px] text-kb-muted">
            Select a match to inspect rival teams side-by-side
          </p>
        </div>
        {selectedId !== null ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadDetailAndSquads(selectedId)}
            aria-label="Refresh match details"
            className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-kb-border bg-kb-surface px-2.5 text-[11px] font-semibold text-kb-text hover:opacity-90 disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        ) : null}
      </div>

      {/* Match selector */}
      {matches.length > 0 ? (
        <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
          <label htmlFor="live-match-picker" className="text-[10px] font-bold uppercase tracking-wide text-kb-muted">
            Selected Match
          </label>
          <select
            id="live-match-picker"
            value={selectedId ?? ''}
            onChange={(e) => setSelectedId(Number(e.target.value))}
            className="min-h-[40px] w-full rounded-lg border border-kb-border bg-kb-bg px-2.5 text-xs font-semibold text-kb-text focus:border-kb-primary focus:outline-none sm:max-w-md sm:text-sm"
          >
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.live ? '[LIVE] ' : m.scores.length === 0 ? '[UPCOMING] ' : '[RESULT] '}
                {m.localTeam.name} vs {m.visitorTeam.name} ({m.league})
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {/* View tabs */}
      <div
        role="tablist"
        aria-label="Live match details tabs"
        className="grid grid-cols-3 rounded-xl border border-kb-border bg-kb-surface/60 p-1"
      >
        {(
          [
            { id: 'scorecard', label: 'Scorecard' },
            { id: 'xi', label: 'Playing XI' },
            { id: 'squads', label: 'Both Squads' },
          ] as const
        ).map((tab) => {
          const active = viewTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setViewTab(tab.id)}
              className={`min-h-[40px] rounded-lg px-2 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#1677C8] text-white shadow-xs'
                  : 'text-kb-muted hover:text-kb-text'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {loading && !detail ? (
        <div className="space-y-2.5" role="status" aria-label="Loading match details">
          <div className="h-32 animate-pulse rounded-xl bg-kb-surface/70" />
          <div className="h-32 animate-pulse rounded-xl bg-kb-surface/50" />
        </div>
      ) : detail ? (
        (() => {
          const isUpcoming =
            !detail.live &&
            detail.winnerTeamId == null &&
            detail.batting.length === 0 &&
            detail.scoreboards.length === 0 &&
            /^(ns|not\s*started|upcoming|scheduled)$/i.test(detail.status.trim())
          const countdown = isUpcoming ? formatCountdown(detail.startingAt, nowMs) : null
          return (
        <>
          {/* Full Match Info Header: Teams, Date/Time IST, Venue, Format, Playing XI Status */}
          <div className="space-y-2 rounded-xl border border-kb-border bg-kb-surface/60 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#1677C8] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                  {detail.type}
                </span>
                {detail.round ? (
                  <span className="rounded border border-kb-border bg-kb-card px-2 py-0.5 text-[10px] font-bold text-kb-text">
                    {detail.round}
                  </span>
                ) : null}
                <span
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    detail.live
                      ? 'bg-red-600 text-white'
                      : isUpcoming
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  {detail.live ? 'Live' : isUpcoming ? 'Upcoming' : detail.status || 'Finished'}
                </span>
                <span className="text-[11px] font-semibold text-kb-muted">{detail.league}</span>
              </div>
              <Link
                href={`/match?id=${detail.id}`}
                className="font-bold text-kb-primary hover:underline"
              >
                Open Full Page →
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-kb-text">
                <TeamLogo
                  name={detail.localTeam.name}
                  code={detail.localTeam.code}
                  imagePath={detail.localTeam.imagePath}
                />
                {detail.localTeam.name}
              </span>
              <span className="text-[11px] font-bold uppercase text-kb-muted">vs</span>
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-kb-text">
                <TeamLogo
                  name={detail.visitorTeam.name}
                  code={detail.visitorTeam.code}
                  imagePath={detail.visitorTeam.imagePath}
                />
                {detail.visitorTeam.name}
              </span>
            </div>

            {!isUpcoming && detail.note ? (
              <p className="text-xs font-bold text-kb-primary">{detail.note}</p>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-kb-muted">
              {detail.startingAt ? (
                <span className="inline-flex items-center gap-1 font-semibold text-kb-text">
                  <Calendar className="h-3.5 w-3.5 text-kb-primary" aria-hidden="true" />
                  {formatIstDateTime(detail.startingAt)}
                </span>
              ) : null}
              {countdown ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-kb-card px-2 py-0.5 font-bold text-kb-primary">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {countdown}
                </span>
              ) : null}
              {detail.venue ? (
                <span className="inline-flex min-w-0 items-center gap-1 text-kb-text">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-kb-primary" aria-hidden="true" />
                  <span>{detail.venue}</span>
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                  detail.lineup.length > 0
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border border-kb-border bg-kb-card text-kb-muted'
                }`}
              >
                <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                {detail.lineup.length > 0
                  ? `Confirmed Playing XI (${detail.lineup.length} players)`
                  : 'Playing XI not announced yet (after toss) · Full squads below'}
              </span>
              {detail.tossWinner ? (
                <span className="text-[11px] font-medium text-kb-text">
                  Toss: {detail.tossWinner} elected to {detail.tossDecision || 'play'}
                </span>
              ) : null}
            </div>
          </div>

          {viewTab === 'scorecard' ? (
            <ScorecardTables
              batting={detail.batting}
              bowling={detail.bowling}
              scoreboards={detail.scoreboards}
              localTeam={detail.localTeam}
              visitorTeam={detail.visitorTeam}
            />
          ) : viewTab === 'xi' ? (
            <PlayingXiPanel
              lineup={detail.lineup}
              localTeam={detail.localTeam}
              visitorTeam={detail.visitorTeam}
            />
          ) : loadingSquads ? (
            <div className="grid gap-3 md:grid-cols-2" role="status" aria-label="Loading squads">
              <div className="h-44 animate-pulse rounded-xl bg-kb-surface/70" />
              <div className="h-44 animate-pulse rounded-xl bg-kb-surface/70" />
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {teamSquadPairs.map(({ team, squad }, idx) => (
                <section
                  key={`${idx}-${team.id}`}
                  className="overflow-hidden rounded-xl border border-kb-border bg-kb-bg/60"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-kb-border border-l-4 border-l-[#1677C8] bg-kb-surface px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                      <Link
                        href={`/team?id=${team.id}`}
                        className="truncate text-xs font-extrabold uppercase tracking-wide text-kb-text hover:text-kb-primary"
                      >
                        {team.name} Squad
                      </Link>
                    </div>
                    <span className="shrink-0 text-[11px] font-bold text-kb-muted">
                      {squad.length}
                    </span>
                  </div>

                  {squad.length === 0 ? (
                    <p className="p-4 text-center text-xs text-kb-muted">
                      Squad not published for this season yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-kb-border">
                      {ROLE_ORDER.map((role) => {
                        const players = squad.filter((p) => squadRoleGroup(p.position) === role)
                        if (players.length === 0) return null
                        return (
                          <div key={`${team.id}-${role}`}>
                            <p className="bg-kb-surface/60 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-kb-primary">
                              {role} ({players.length})
                            </p>
                            <ul className="divide-y divide-kb-border/70">
                              {players.map((p) => (
                                <li key={`${team.id}-${p.id}`}>
                                  <Link
                                    href={`/player?id=${p.id}`}
                                    className="flex items-center gap-2.5 px-3 py-2 transition-colors hover:bg-kb-surface/60"
                                  >
                                    <PlayerAvatar name={p.name} imagePath={p.imagePath} />
                                    <div className="min-w-0">
                                      <p className="truncate text-xs font-bold text-kb-text sm:text-sm">
                                        {p.name}
                                      </p>
                                      <p className="truncate text-[10px] text-kb-muted sm:text-[11px]">
                                        {[p.position, p.battingStyle, p.bowlingStyle]
                                          .filter(Boolean)
                                          .join(' · ') || 'Player'}
                                      </p>
                                    </div>
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </>
          )
        })()
      ) : (
        <p className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-5 text-center text-xs text-kb-muted">
          No matches available from Sportmonks right now.
        </p>
      )}
    </section>
  )
}
