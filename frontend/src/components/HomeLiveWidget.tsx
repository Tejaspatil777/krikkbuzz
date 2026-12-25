'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, MessageCircle, Radio, Sparkles, Target } from 'lucide-react'
import { getBalls, getMatch } from '@/lib/api'
import { DEFAULT_MATCH_ID } from '@/lib/config'
import type { BallDto, MatchDto } from '@/lib/types'

/**
 * Shows the live match (real Sportmonks feed when in play, otherwise the
 * always-live simulated demo match) right on the home page so fans can jump
 * directly into live commentary, predictions, chat, and Ask AI.
 */
export function HomeLiveWidget({ hasRealLiveMatch }: { hasRealLiveMatch: boolean }) {
  const [match, setMatch] = useState<MatchDto | null>(null)
  const [latestBall, setLatestBall] = useState<BallDto | null>(null)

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
      }
    }
    void load()
    const timer = setInterval(() => void load(), 3000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])

  if (!match) return null

  const battingTeam = match.innings === 1 ? match.teams[0] : match.teams[1]
  const bowlingTeam = match.innings === 1 ? match.teams[1] : match.teams[0]

  return (
    <section
      aria-label="Live match centre preview"
      className="rounded-2xl border border-kb-border bg-kb-card p-4 shadow-xs"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        {/* Left: Live badge, score, and latest commentary line */}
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

        {/* Right: Balanced quick action grid */}
        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap md:w-[290px] md:grid md:grid-cols-2">
          <Link
            href="/live?tab=live"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#1677C8] px-3 text-xs font-bold text-white transition-colors hover:bg-[#125F9E]"
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            Commentary
          </Link>
          <Link
            href="/live?tab=predict"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-kb-border bg-kb-surface px-3 text-xs font-semibold text-kb-text transition-colors hover:bg-kb-bg"
          >
            <Target className="h-3.5 w-3.5 text-kb-primary" aria-hidden="true" />
            Predict
          </Link>
          <Link
            href="/live?tab=chat"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-kb-border bg-kb-surface px-3 text-xs font-semibold text-kb-text transition-colors hover:bg-kb-bg"
          >
            <MessageCircle className="h-3.5 w-3.5 text-kb-primary" aria-hidden="true" />
            Fan Chat
          </Link>
          <Link
            href="/live?tab=ask"
            className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-kb-border bg-kb-surface px-3 text-xs font-semibold text-kb-text transition-colors hover:bg-kb-bg"
          >
            <Sparkles className="h-3.5 w-3.5 text-kb-primary" aria-hidden="true" />
            Ask AI
          </Link>
        </div>
      </div>
    </section>
  )
}
