'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, Award, Calendar, MapPin, RefreshCw } from 'lucide-react'
import { ApiClientError, getCricketMatchDetail, getCricketTeamSquad } from '@/lib/api'
import { formatIstDateTime } from '@/lib/cricket-format'
import type { RealFixtureDetailDto, SquadPlayerDto } from '@/lib/types'
import { CompactCommentary } from './CompactCommentary'
import { TeamLogo } from './MatchCards'
import { PlayingXiPanel, ScorecardTables } from './ScorecardTables'
import { PlayerAvatar } from './TeamDetailView'

const LIVE_POLL_MS = 25_000

export function MatchDetailView({ matchId }: { matchId: string | null }) {
  const [detail, setDetail] = useState<RealFixtureDetailDto | null>(null)
  const [localSquad, setLocalSquad] = useState<SquadPlayerDto[]>([])
  const [visitorSquad, setVisitorSquad] = useState<SquadPlayerDto[]>([])
  const [loadingSquads, setLoadingSquads] = useState(false)
  const [loading, setLoading] = useState(Boolean(matchId))
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'scorecard' | 'xi' | 'squads'>('scorecard')

  const load = useCallback(async () => {
    if (!matchId || !/^\d+$/.test(matchId)) {
      setLoading(false)
      setError('Select a match from the Home dashboard to view its full scorecard.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await getCricketMatchDetail(matchId)
      setDetail(res)
      if (res.batting.length === 0 && res.scoreboards.length === 0) {
        setActiveTab(res.lineup.length > 0 ? 'xi' : 'squads')
      }
      const seasonId = res.seasonId ?? 1715
      setLoadingSquads(true)
      const [s1, s2] = await Promise.allSettled([
        getCricketTeamSquad(res.localTeam.id, seasonId),
        getCricketTeamSquad(res.visitorTeam.id, seasonId),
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
      setLoadingSquads(false)
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to load match scorecard right now.',
      )
    } finally {
      setLoading(false)
    }
  }, [matchId])

  useEffect(() => {
    void load()
  }, [load])

  // Controlled polling ONLY for truly in-play matches
  useEffect(() => {
    if (!detail?.live) return
    const timer = setInterval(() => {
      void load()
    }, LIVE_POLL_MS)
    return () => clearInterval(timer)
  }, [detail?.live, load])

  return (
    <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 space-y-4 px-3 py-3.5 sm:px-4 sm:py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex min-h-[36px] items-center gap-1.5 text-sm font-semibold text-kb-primary hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Home
        </Link>

        {matchId && /^\d+$/.test(matchId) ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <Link
            href="/"
            className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
          >
            Browse Matches
          </Link>
        </div>
      ) : null}

      {loading && !detail ? (
        <div className="space-y-3" role="status" aria-label="Loading match centre">
          <div className="h-32 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60" />
          <div className="h-72 animate-pulse rounded-xl border border-kb-border bg-kb-surface/50" />
          <div className="h-56 animate-pulse rounded-xl border border-kb-border bg-kb-surface/50" />
        </div>
      ) : null}

      {detail ? (
        <>
          {/* Compact Match Header so Batting & Bowling appear right above the fold */}
          <section className="rounded-2xl border border-kb-border bg-kb-surface p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-kb-muted">
                {detail.league} · {detail.type}
                {detail.round ? ` · ${detail.round}` : ''}
              </p>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  detail.live
                    ? 'bg-red-600 text-white'
                    : 'border border-kb-border bg-kb-card text-kb-text'
                }`}
              >
                {detail.live ? (
                  <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
                ) : null}
                {detail.live ? 'Live' : detail.status}
              </span>
            </div>

            <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
              {[detail.localTeam, detail.visitorTeam].map((team, idx) => {
                const innings = detail.scores.filter((s) => s.teamId === team.id)
                const isWinner = detail.winnerTeamId !== null && detail.winnerTeamId === team.id
                return (
                  <div
                    key={`${detail.id}-${idx}-${team.id}`}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                      isWinner
                        ? 'border-kb-primary bg-kb-card'
                        : 'border-kb-border bg-kb-card/80'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                      <Link
                        href={`/team?id=${team.id}`}
                        className="truncate text-sm font-extrabold text-kb-text hover:text-kb-primary sm:text-base"
                      >
                        {team.name}
                      </Link>
                    </div>
                    <span className="shrink-0 text-right text-sm font-extrabold whitespace-nowrap tabular-nums text-kb-text sm:text-lg">
                      {innings.length > 0
                        ? innings.map((s) => `${s.score}/${s.wickets} (${s.overs})`).join(' & ')
                        : '—'}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px] text-kb-muted sm:text-xs">
              {detail.note ? (
                <span className="font-bold text-kb-primary">{detail.note}</span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3 text-kb-primary" aria-hidden="true" />
                {formatIstDateTime(detail.startingAt)}
              </span>
              {detail.venue ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 text-kb-primary" aria-hidden="true" />
                  {detail.venue}
                </span>
              ) : null}
              {detail.tossWinner ? (
                <span>
                  Toss: <strong className="text-kb-text">{detail.tossWinner}</strong>
                  {detail.tossDecision ? ` (${detail.tossDecision})` : ''}
                </span>
              ) : null}
              {detail.manOfMatch ? (
                <span className="inline-flex items-center gap-1">
                  <Award className="h-3 w-3 text-kb-primary" aria-hidden="true" />
                  POTM: <strong className="text-kb-text">{detail.manOfMatch}</strong>
                </span>
              ) : null}
            </div>
          </section>

          {/* PRIMARY FULL-WIDTH FOCUS: Batting & Bowling Scorecard, Playing XI, or Both Squads */}
          <section className="space-y-3" aria-label="Match scorecard and squads">
            <div className="grid w-full grid-cols-3 rounded-xl border border-kb-border bg-kb-card p-1 sm:inline-flex sm:w-auto">
              <button
                type="button"
                onClick={() => setActiveTab('scorecard')}
                className={`min-h-[42px] rounded-lg px-3 text-xs font-extrabold uppercase tracking-wide transition-colors sm:px-5 ${
                  activeTab === 'scorecard'
                    ? 'bg-[#1677C8] text-white'
                    : 'text-kb-muted hover:text-kb-text'
                }`}
              >
                Scorecard
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('xi')}
                className={`min-h-[42px] rounded-lg px-3 text-xs font-extrabold uppercase tracking-wide transition-colors sm:px-5 ${
                  activeTab === 'xi'
                    ? 'bg-[#1677C8] text-white'
                    : 'text-kb-muted hover:text-kb-text'
                }`}
              >
                Playing XI ({detail.lineup.filter((p) => !p.isSubstitute).length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('squads')}
                className={`min-h-[42px] rounded-lg px-3 text-xs font-extrabold uppercase tracking-wide transition-colors sm:px-5 ${
                  activeTab === 'squads'
                    ? 'bg-[#1677C8] text-white'
                    : 'text-kb-muted hover:text-kb-text'
                }`}
              >
                Both Squads
              </button>
            </div>

            {activeTab === 'scorecard' ? (
              <ScorecardTables
                batting={detail.batting}
                bowling={detail.bowling}
                scoreboards={detail.scoreboards}
                localTeam={detail.localTeam}
                visitorTeam={detail.visitorTeam}
              />
            ) : activeTab === 'xi' ? (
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
                {[
                  { team: detail.localTeam, squad: localSquad },
                  { team: detail.visitorTeam, squad: visitorSquad },
                ].map(({ team, squad }, idx) => (
                  <section
                    key={`${idx}-${team.id}`}
                    className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-kb-border border-l-4 border-l-[#1677C8] bg-kb-surface px-3.5 py-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                        <Link
                          href={`/team?id=${team.id}`}
                          className="truncate text-xs font-extrabold uppercase tracking-wide text-kb-text hover:text-kb-primary"
                        >
                          {team.name} Squad
                        </Link>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-kb-muted">
                        {squad.length}
                      </span>
                    </div>
                    {squad.length === 0 ? (
                      <p className="p-4 text-center text-xs text-kb-muted">
                        Squad not published for this season yet.
                      </p>
                    ) : (
                      <ul className="divide-y divide-kb-border">
                        {squad.map((p) => (
                          <li key={`${team.id}-${p.id}`}>
                            <Link
                              href={`/player?id=${p.id}`}
                              className="flex items-center gap-2.5 px-3.5 py-2 transition-colors hover:bg-kb-surface/60"
                            >
                              <PlayerAvatar name={p.name} imagePath={p.imagePath} />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-bold text-kb-text sm:text-sm">
                                  {p.name}
                                </p>
                                <p className="truncate text-[10px] text-kb-muted sm:text-[11px]">
                                  {[p.position, p.battingStyle].filter(Boolean).join(' · ') || 'Player'}
                                </p>
                              </div>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            )}
          </section>

          {/* SECONDARY: Compact Ball-by-Ball section placed at the bottom */}
          <section className="pt-2" aria-label="Ball by ball commentary">
            <CompactCommentary balls={detail.balls} live={detail.live} />
          </section>
        </>
      ) : null}
    </main>
  )
}
