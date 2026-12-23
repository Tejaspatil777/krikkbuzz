'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { AlertCircle, ArrowRight, Calendar, Clock, MapPin, RefreshCw, Trophy } from 'lucide-react'
import { formatCountdown, formatIstDate, formatIstDateTime } from '@/lib/cricket-format'
import type { LeagueDto, RealFixtureSummaryDto } from '@/lib/types'

export function TeamLogo({
  name,
  code,
  imagePath,
}: {
  name: string
  code: string
  imagePath: string | null
}) {
  const [broken, setBroken] = useState(false)
  if (imagePath && !broken) {
    return (
      <img
        src={imagePath}
        alt={`${name} logo`}
        width={24}
        height={24}
        loading="lazy"
        onError={() => setBroken(true)}
        className="h-6 w-6 shrink-0 rounded-full border border-kb-border bg-white object-contain p-0.5"
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-kb-border bg-kb-surface text-[9px] font-bold uppercase text-kb-primary"
    >
      {(code || name).slice(0, 3)}
    </span>
  )
}

function teamScoreText(match: RealFixtureSummaryDto, teamId: number): string {
  const innings = match.scores.filter((s) => s.teamId === teamId)
  if (innings.length === 0) return '—'
  return innings.map((s) => `${s.score}/${s.wickets} (${s.overs})`).join(' & ')
}

export function LiveMatchCard({ match }: { match: RealFixtureSummaryDto }) {
  return (
    <article className="flex h-full flex-col justify-between rounded-xl border border-kb-border bg-kb-card p-4 shadow-xs transition-colors hover:border-kb-primary">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-bold uppercase tracking-wide text-kb-muted">
            {match.league} · {match.type}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            <span className="h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" />
            Live
          </span>
        </div>

        <div className="mt-3 space-y-2">
          {[match.localTeam, match.visitorTeam].map((team, idx) => (
            <div key={`${match.id}-${idx}-${team.id || team.code}`} className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                <span className="truncate text-sm font-bold text-kb-text">{team.name}</span>
              </div>
              <span className="shrink-0 text-sm font-extrabold tabular-nums text-kb-text">
                {teamScoreText(match, team.id)}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-2.5 text-xs font-semibold text-kb-primary">
          {match.note || match.status}
        </p>
        {match.venue ? (
          <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-kb-muted">
            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{match.venue}</span>
          </p>
        ) : null}
      </div>

      <Link
        href={`/match?id=${match.id}`}
        className="mt-3 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-kb-surface px-3 text-xs font-bold text-kb-primary transition-colors hover:bg-[#1677C8] hover:text-white"
      >
        View Scorecard
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </article>
  )
}

export function ResultMatchCard({ match }: { match: RealFixtureSummaryDto }) {
  return (
    <article className="flex h-full flex-col justify-between rounded-xl border border-kb-border bg-kb-card p-4 shadow-xs transition-colors hover:border-kb-primary">
      <div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-kb-muted">
          <span className="truncate font-bold uppercase tracking-wide">{match.league}</span>
          <span className="shrink-0 font-medium">{formatIstDate(match.startingAt)}</span>
        </div>

        <div className="mt-3 space-y-2">
          {[match.localTeam, match.visitorTeam].map((team, idx) => {
            const isWinner = match.winnerTeamId !== null && match.winnerTeamId === team.id
            return (
              <div key={`${match.id}-${idx}-${team.id || team.code}`} className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                  <span
                    className={`truncate text-sm ${
                      isWinner ? 'font-extrabold text-kb-text' : 'font-semibold text-kb-muted'
                    }`}
                  >
                    {team.name}
                  </span>
                </div>
                <span
                  className={`shrink-0 text-sm tabular-nums ${
                    isWinner ? 'font-extrabold text-kb-text' : 'font-semibold text-kb-muted'
                  }`}
                >
                  {teamScoreText(match, team.id)}
                </span>
              </div>
            )
          })}
        </div>

        <p className="mt-2.5 text-xs font-semibold text-kb-primary">
          {match.note || match.status}
        </p>
      </div>

      <Link
        href={`/match?id=${match.id}`}
        className="mt-3 inline-flex min-h-[38px] items-center justify-between rounded-lg border border-kb-border bg-kb-surface/50 px-3 text-xs font-semibold text-kb-primary transition-colors hover:bg-kb-surface"
      >
        <span>Full Scorecard</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </article>
  )
}

export function UpcomingMatchCard({
  match,
  nowMs,
}: {
  match: RealFixtureSummaryDto
  nowMs: number
}) {
  const countdown = formatCountdown(match.startingAt, nowMs)
  return (
    <article className="flex h-full flex-col justify-between rounded-xl border border-kb-border bg-kb-card p-3 shadow-xs transition-colors hover:border-kb-primary sm:p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[10px] font-bold uppercase tracking-wide text-kb-muted sm:text-[11px]">
            {match.league} · {match.type}
          </span>
          {countdown ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-kb-surface px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-kb-primary">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {countdown}
            </span>
          ) : null}
        </div>

        {/* Crisp compact matchup layout */}
        <div className="mt-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg border border-kb-border bg-kb-surface/40 px-2.5 py-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <TeamLogo
              name={match.localTeam.name}
              code={match.localTeam.code}
              imagePath={match.localTeam.imagePath}
            />
            <span className="truncate text-xs font-extrabold text-kb-text sm:text-sm">
              {match.localTeam.code || match.localTeam.name}
            </span>
          </div>
          <span className="text-[10px] font-extrabold uppercase text-kb-muted">vs</span>
          <div className="flex min-w-0 items-center justify-end gap-1.5 text-right">
            <span className="truncate text-xs font-extrabold text-kb-text sm:text-sm">
              {match.visitorTeam.code || match.visitorTeam.name}
            </span>
            <TeamLogo
              name={match.visitorTeam.name}
              code={match.visitorTeam.code}
              imagePath={match.visitorTeam.imagePath}
            />
          </div>
        </div>

        <p className="mt-1.5 truncate text-[11px] font-medium text-kb-muted">
          {match.localTeam.name} vs {match.visitorTeam.name}
        </p>

        <div className="mt-2 space-y-1 text-[11px] text-kb-muted sm:text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-kb-text">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-kb-primary" aria-hidden="true" />
            <span className="truncate">{formatIstDateTime(match.startingAt)}</span>
          </p>
          {match.venue ? (
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{match.venue}</span>
            </p>
          ) : null}
        </div>
      </div>

      <Link
        href={`/match?id=${match.id}`}
        className="mt-2.5 inline-flex min-h-[38px] items-center justify-between rounded-lg border border-kb-border bg-kb-surface/50 px-3 text-xs font-semibold text-kb-primary transition-colors hover:bg-kb-surface"
      >
        <span>Match Preview</span>
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </article>
  )
}

export function SeriesCard({ series }: { series: LeagueDto }) {
  return (
    <Link
      href={series.seasonId ? `/series?seasonId=${series.seasonId}` : '/series'}
      className="flex items-center justify-between gap-3 rounded-xl border border-kb-border bg-kb-card p-4 shadow-xs transition-colors hover:border-kb-primary hover:bg-kb-surface/50"
    >
      <div className="flex min-w-0 items-center gap-3">
        {series.imagePath ? (
          <img
            src={series.imagePath}
            alt={`${series.name} logo`}
            width={40}
            height={40}
            loading="lazy"
            className="h-10 w-10 shrink-0 rounded-lg border border-kb-border bg-white object-contain p-1"
          />
        ) : (
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-kb-surface text-kb-primary">
            <Trophy className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-bold text-kb-text">{series.name}</p>
            {series.id === 1 || /\b(ipl|indian premier)\b/i.test(series.name) ? (
              <span className="shrink-0 rounded bg-[#1677C8] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                Featured
              </span>
            ) : null}
          </div>
          <p className="text-xs text-kb-muted">
            {[series.code, series.type].filter(Boolean).join(' · ') || 'Tournament'}
          </p>
        </div>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-kb-primary" aria-hidden="true" />
    </Link>
  )
}

export function isIplLeague(series: LeagueDto): boolean {
  return (
    series.id === 1 ||
    /\b(ipl|indian premier league)\b/i.test(`${series.name} ${series.code ?? ''}`)
  )
}

export function IplAccessNoticeCard({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`rounded-xl border border-dashed border-amber-300 bg-amber-50/70 dark:border-amber-800/80 dark:bg-amber-950/25 ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-300/80 bg-white text-[11px] font-extrabold text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
            IPL
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-kb-text">
              Indian Premier League (IPL)
            </p>
            <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Not included in current Sportmonks plan
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
          Locked
        </span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-kb-muted">
        Sportmonks returned &ldquo;This league is not accessible from your subscription&rdquo; for league #1. No fake IPL matches are shown — enable IPL in your Sportmonks plan to unlock live scores, fixtures, and points table automatically.
      </p>
    </div>
  )
}

export function MatchSection({
  id,
  title,
  subtitle,
  viewAllHref,
  loading,
  error,
  emptyTitle,
  emptyDescription,
  emptyAction,
  onRetry,
  children,
}: {
  id: string
  title: string
  subtitle?: string
  viewAllHref?: string
  loading: boolean
  error: string | null
  emptyTitle: string
  emptyDescription: string
  emptyAction?: ReactNode
  onRetry?: () => void
  children: ReactNode | null
}) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id={id} className="text-lg font-extrabold tracking-tight text-kb-text">
            {title}
          </h2>
          {subtitle ? <p className="text-xs text-kb-muted">{subtitle}</p> : null}
        </div>
        {viewAllHref ? (
          <Link
            href={viewAllHref}
            className="inline-flex items-center gap-1 text-xs font-bold text-kb-primary hover:underline"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-300 bg-white px-3 text-xs font-semibold text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-red-950 dark:text-red-100"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          ) : null}
        </div>
      ) : loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label={`Loading ${title}`}>
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 animate-pulse rounded-xl border border-kb-border bg-kb-surface/60" />
          ))}
        </div>
      ) : children ? (
        children
      ) : (
        <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/40 p-6 text-center">
          <p className="text-sm font-bold text-kb-text">{emptyTitle}</p>
          <p className="mt-1 text-xs text-kb-muted">{emptyDescription}</p>
          {emptyAction ? <div className="mt-3">{emptyAction}</div> : null}
        </div>
      )}
    </section>
  )
}
