'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { MessageCircle, Radio, Sparkles, Target } from 'lucide-react'
import { getBalls, getMatch } from '@/lib/api'
import { DEFAULT_MATCH_ID } from '@/lib/config'
import type { BallDto, MatchDto } from '@/lib/types'

/**
 * Shows the live match (real Sportmonks feed when in play, otherwise the
 * always-live simulated demo match) right inside the home page hero so fans
 * can jump directly into live commentary, predictions, chat, and Ask AI.
 */
export function HomeLiveWidget({
  hasRealLiveMatch,
  variant = 'hero',
}: {
  hasRealLiveMatch: boolean
  variant?: 'hero' | 'card'
}) {
  const [match, setMatch] = useState<MatchDto | null>(null)
  const [latestBall, setLatestBall] = useState<BallDto | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const detail = await getMatch(DEFAULT_MATCH_ID)
        if (!active) return
        setMatch(detail.match)
        const since = Math.max(0, detail.match.lastSeq - 3)
        const ballsRes = await getBalls(DEFAULT_MATCH_ID, since)
        if (!active) return
        const newest = ballsRes.balls[ballsRes.balls.length - 1] ?? null
        if (newest) setLatestBall(newest)
      } catch {
        // Keep home dashboard resilient even if live widget fetch fails.
      } finally {
        if (active) setLoaded(true)
      }
    }
    void load()
    const timer = setInterval(() => void load(), 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  const isHero = variant === 'hero'

  if (!loaded) {
    return (
      <div
        aria-label="Loading live match preview"
        className={
          isHero
            ? 'h-[196px] animate-pulse rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md'
            : 'h-[132px] animate-pulse rounded-2xl border border-kb-border bg-kb-card p-4'
        }
      />
    )
  }

  if (!match) return null

  const battingTeam = match.innings === 1 ? match.teams[0] : match.teams[1]
  const bowlingTeam = match.innings === 1 ? match.teams[1] : match.teams[0]

  const quickActions = [
    { href: '/live?tab=live', label: 'Commentary', icon: Radio, primary: true },
    { href: '/live?tab=predict', label: 'Predict', icon: Target, primary: false },
    { href: '/live?tab=chat', label: 'Fan Chat', icon: MessageCircle, primary: false },
    { href: '/live?tab=ask', label: 'Ask AI', icon: Sparkles, primary: false },
  ] as const

  if (isHero) {
    return (
      <section
        aria-label="Live match centre preview"
        className="relative overflow-hidden rounded-2xl border border-white/18 bg-white/10 p-4 text-white shadow-lg backdrop-blur-md sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
              hasRealLiveMatch
                ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-emerald-300/40'
                : 'bg-sky-300/20 text-sky-100 ring-1 ring-sky-200/35'
            }`}
          >
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                  hasRealLiveMatch ? 'bg-emerald-300' : 'bg-sky-200'
                }`}
              />
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${
                  hasRealLiveMatch ? 'bg-emerald-300' : 'bg-sky-200'
                }`}
              />
            </span>
            {hasRealLiveMatch ? 'Real Live Match' : 'Live Demo Match'}
          </span>
          <span className="text-[11px] font-medium text-sky-100/80">
            Innings {match.innings}
          </span>
        </div>

        <p className="mt-2 truncate text-xs font-medium text-sky-100/80">
          {battingTeam} <span className="text-sky-200/60">vs</span> {bowlingTeam}
        </p>

        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-extrabold leading-none tracking-tight tabular-nums text-white sm:text-[34px]">
              {match.score.runs}/{match.score.wickets}
            </span>
            <span className="text-sm font-semibold tabular-nums text-sky-100/85">
              ({match.score.overs} ov)
            </span>
          </div>
          <span className="rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-[11px] font-bold tabular-nums text-sky-100">
            RR {match.score.runRate.toFixed(2)}
          </span>
        </div>

        <div className="mt-3 rounded-xl border border-white/12 bg-black/20 px-3 py-2">
          {latestBall ? (
            <p className="line-clamp-1 text-xs text-sky-50/90">
              <span className="mr-1.5 font-extrabold tabular-nums text-sky-300">
                {latestBall.over}.{latestBall.ball}
              </span>
              <span>
                {latestBall.commentary ?? `${latestBall.batter} vs ${latestBall.bowler}`}
              </span>
            </p>
          ) : (
            <p className="text-xs text-sky-100/75">
              Waiting for the next delivery from the match feed…
            </p>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          {quickActions.map(({ href, label, icon: Icon, primary }) => (
            <Link
              key={href}
              href={href}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition ${
                primary
                  ? 'bg-white text-[#0b2545] shadow-xs hover:bg-sky-50'
                  : 'border border-white/20 bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section
      aria-label="Live match centre preview"
      className="rounded-2xl border border-kb-border bg-kb-card p-4 shadow-xs"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                hasRealLiveMatch
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
              }`}
            >
              <Radio className="h-3 w-3" aria-hidden="true" />
              {hasRealLiveMatch ? 'Real Live Match' : 'Live Demo Match'}
            </span>
            <span className="truncate text-xs font-medium text-kb-muted">
              Innings {match.innings} · {battingTeam} vs {bowlingTeam}
            </span>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-sm font-bold text-kb-text">{battingTeam}</span>
            <span className="text-2xl font-extrabold leading-none tabular-nums text-kb-text">
              {match.score.runs}/{match.score.wickets}
            </span>
            <span className="text-sm font-semibold tabular-nums text-kb-muted">
              ({match.score.overs} ov)
            </span>
            <span className="rounded-md bg-kb-surface px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-kb-muted">
              RR {match.score.runRate.toFixed(2)}
            </span>
          </div>

          {latestBall ? (
            <p className="truncate text-xs text-kb-muted">
              <span className="mr-1.5 font-bold tabular-nums text-kb-primary">
                {latestBall.over}.{latestBall.ball}
              </span>
              <span className="text-kb-text/90">
                {latestBall.commentary ?? `${latestBall.batter} vs ${latestBall.bowler}`}
              </span>
            </p>
          ) : null}
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 md:w-[290px]">
          {quickActions.map(({ href, label, icon: Icon, primary }) => (
            <Link
              key={href}
              href={href}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-colors ${
                primary
                  ? 'bg-[#1677C8] text-white hover:bg-[#125F9E]'
                  : 'border border-kb-border bg-kb-surface text-kb-text hover:bg-kb-bg'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}
