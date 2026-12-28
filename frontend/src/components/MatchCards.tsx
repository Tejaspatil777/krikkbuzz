'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Clock,
  Lock,
  MapPin,
  RefreshCw,
  Trophy,
} from 'lucide-react'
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
    <article className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-kb-border border-t-2 border-t-red-500 bg-kb-card shadow-xs transition-all hover:-translate-y-0.5 hover:border-kb-primary/60 hover:shadow-md">
      <div className="p-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[10px] font-bold uppercase tracking-wider text-kb-muted">
            {match.league} · {match.type}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" aria-hidden="true" />
            Live
          </span>
        </div>

        <div className="mt-3.5 space-y-2.5">
          {[match.localTeam, match.visitorTeam].map((team, idx) => (
            <div
              key={`${match.id}-${idx}-${team.id || team.code}`}
              className="flex items-center justify-between gap-2"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                <span className="truncate text-sm font-bold text-kb-text">{team.name}</span>
              </div>
              <span className="shrink-0 text-sm font-extrabold tabular-nums text-kb-text">
                {teamScoreText(match, team.id)}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-3 text-xs font-semibold text-red-600 dark:text-red-400">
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
        className="flex min-h-[40px] items-center justify-between border-t border-kb-border/80 bg-kb-surface/35 px-4 text-xs font-bold text-kb-primary transition-colors hover:bg-kb-surface"
      >
        <span>View Scorecard</span>
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </article>
  )
}

export function ResultMatchCard({ match }: { match: RealFixtureSummaryDto }) {
  return (
    <article className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-kb-border bg-kb-card shadow-xs transition-all hover:-translate-y-0.5 hover:border-kb-primary/60 hover:shadow-md">
      <div className="p-4 pb-3">
        <div className="flex items-center justify-between gap-2 text-[10px] text-kb-muted">
          <span className="truncate font-bold uppercase tracking-wider">{match.league}</span>
          <span className="shrink-0 rounded-md bg-kb-surface/80 px-1.5 py-0.5 font-semibold text-kb-muted">
            {formatIstDate(match.startingAt)}
          </span>
        </div>

        <div className="mt-3.5 space-y-2.5">
          {[match.localTeam, match.visitorTeam].map((team, idx) => {
            const isWinner = match.winnerTeamId !== null && match.winnerTeamId === team.id
            return (
              <div
                key={`${match.id}-${idx}-${team.id || team.code}`}
                className="flex items-center justify-between gap-2"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <TeamLogo name={team.name} code={team.code} imagePath={team.imagePath} />
                  <span
                    className={`truncate text-sm ${
                      isWinner ? 'font-extrabold text-kb-text' : 'font-medium text-kb-muted'
                    }`}
                  >
                    {team.name}
                  </span>
                  {isWinner ? (
                    <span
                      title="Winner"
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                      aria-hidden="true"
                    />
                  ) : null}
                </div>
                <span
                  className={`shrink-0 text-sm tabular-nums ${
                    isWinner ? 'font-extrabold text-kb-text' : 'font-medium text-kb-muted'
                  }`}
                >
                  {teamScoreText(match, team.id)}
                </span>
              </div>
            )
          })}
        </div>

        <p className="mt-3 line-clamp-2 text-xs font-semibold text-kb-primary">
          {match.note || match.status}
        </p>
      </div>

      <Link
        href={`/match?id=${match.id}`}
        className="flex min-h-[40px] items-center justify-between border-t border-kb-border/80 bg-kb-surface/35 px-4 text-xs font-bold text-kb-primary transition-colors hover:bg-kb-surface"
      >
        <span>Full Scorecard</span>
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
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
    <article className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-kb-border bg-kb-card shadow-xs transition-all hover:-translate-y-0.5 hover:border-kb-primary/60 hover:shadow-md">
      <div className="p-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[10px] font-bold uppercase tracking-wider text-kb-muted">
            {match.league} · {match.type}
          </span>
          {countdown ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-800/70">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {countdown}
            </span>
          ) : null}
        </div>

        {/* Crisp matchup strip */}
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-kb-border/80 bg-kb-surface/45 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <TeamLogo
              name={match.localTeam.name}
              code={match.localTeam.code}
              imagePath={match.localTeam.imagePath}
            />
            <span className="truncate text-xs font-extrabold text-kb-text sm:text-sm">
              {match.localTeam.code || match.localTeam.name}
            </span>
          </div>
          <span className="rounded-full border border-kb-border bg-kb-card px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-kb-muted">
            vs
          </span>
          <div className="flex min-w-0 items-center justify-end gap-2 text-right">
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

        <p className="mt-2 truncate text-xs font-semibold text-kb-text/90">
          {match.localTeam.name} vs {match.visitorTeam.name}
        </p>

        <div className="mt-2 space-y-1 text-[11px] text-kb-muted">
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
        className="flex min-h-[40px] items-center justify-between border-t border-kb-border/80 bg-kb-surface/35 px-4 text-xs font-bold text-kb-primary transition-colors hover:bg-kb-surface"
      >
        <span>Match Preview</span>
        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
    </article>
  )
}

export function SeriesCard({ series }: { series: LeagueDto }) {
  return (
    <Link
      href={series.seasonId ? `/series?seasonId=${series.seasonId}` : '/series'}
      className="group flex items-center justify-between gap-3 rounded-2xl border border-kb-border bg-kb-card p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-kb-primary/60 hover:shadow-md"
    >
      <div className="flex min-w-0 items-center gap-3">
        {series.imagePath ? (
          <img
            src={series.imagePath}
            alt={`${series.name} logo`}
            width={42}
            height={42}
            loading="lazy"
            className="h-11 w-11 shrink-0 rounded-xl border border-kb-border bg-white object-contain p-1"
          />
        ) : (
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-kb-surface text-kb-primary">
            <Trophy className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-bold text-kb-text">{series.name}</p>
            {series.id === 1 || /\b(ipl|indian premier)\b/i.test(series.name) ? (
              <span className="shrink-0 rounded-full bg-[#1677C8] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                Featured
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-kb-muted">
            {[series.code, series.type].filter(Boolean).join(' · ') || 'Tournament'}
          </p>
        </div>
      </div>
      <ArrowRight
        className="h-4 w-4 shrink-0 text-kb-primary transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      />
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
      className={`rounded-2xl border border-amber-200/90 bg-amber-50/75 dark:border-amber-900/70 dark:bg-amber-950/25 ${
        compact ? 'p-3.5' : 'p-4'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-300/80 bg-white text-[11px] font-extrabold text-amber-800 shadow-2xs dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
            IPL
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-kb-text">
              Indian Premier League (IPL)
            </p>
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
              Not included in current Sportmonks plan
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300/80 bg-white px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Locked
        </span>
      </div>
      <p className="mt-2.5 text-xs leading-relaxed text-kb-muted">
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
    <section aria-labelledby={id} className="scroll-mt-20 space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-1 h-5 w-1 shrink-0 rounded-full bg-[#1677C8]"
          />
          <div className="min-w-0">
            <h2 id={id} className="text-lg font-extrabold tracking-tight text-kb-text sm:text-xl">
              {title}
            </h2>
            {subtitle ? <p className="text-xs text-kb-muted">{subtitle}</p> : null}
          </div>
        </div>
        {viewAllHref ? (
          <Link
            href={viewAllHref}
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-kb-border bg-kb-card px-3 py-1.5 text-xs font-bold text-kb-primary shadow-2xs transition-colors hover:border-kb-primary/50 hover:bg-kb-surface"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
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
        <div
          className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3"
          role="status"
          aria-label={`Loading ${title}`}
        >
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60"
            />
          ))}
        </div>
      ) : children ? (
        children
      ) : (
        <div className="rounded-2xl border border-kb-border bg-kb-card p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-kb-text sm:text-base">{emptyTitle}</p>
              <p className="mt-1 text-xs text-kb-muted sm:text-sm">{emptyDescription}</p>
            </div>
            {emptyAction ? <div className="w-full md:w-auto md:max-w-2xl md:flex-1">{emptyAction}</div> : null}
          </div>
        </div>
      )}
    </section>
  )
}
