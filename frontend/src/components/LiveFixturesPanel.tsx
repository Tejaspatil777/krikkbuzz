'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Calendar, Clock, MapPin, Radio, RefreshCw } from 'lucide-react'
import { getCricketLive, getCricketUpcoming } from '@/lib/api'
import { formatCountdown, formatIstDateTime } from '@/lib/cricket-format'
import type { RealFixtureSummaryDto } from '@/lib/types'
import { HorizontalSlider } from './HorizontalSlider'
import { LiveMatchCard, TeamLogo } from './MatchCards'

export function LiveFixturesPanel({
  selectedMatchId,
  onSelectMatch,
}: {
  selectedMatchId?: number | null
  onSelectMatch?: (matchId: number) => void
} = {}) {
  const [live, setLive] = useState<RealFixtureSummaryDto[]>([])
  const [upcoming, setUpcoming] = useState<RealFixtureSummaryDto[]>([])
  const [loading, setLoading] = useState(true)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const load = useCallback(async () => {
    setLoading(true)
    const [liveRes, upRes] = await Promise.allSettled([
      getCricketLive(),
      getCricketUpcoming({ limit: 6 }),
    ])
    if (liveRes.status === 'fulfilled') setLive(liveRes.value.matches)
    if (upRes.status === 'fulfilled') setUpcoming(upRes.value.matches)
    setLoading(false)
  }, [])

  useEffect(() => {
    void load()
    const tick = setInterval(() => setNowMs(Date.now()), 60_000)
    return () => clearInterval(tick)
  }, [load])

  return (
    <section
      aria-labelledby="live-upcoming-heading"
      className="space-y-4 rounded-2xl border border-kb-border bg-kb-surface/50 p-3.5 sm:p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            id="live-upcoming-heading"
            className="text-sm font-extrabold uppercase tracking-wide text-kb-text"
          >
            Live &amp; Upcoming Matches
          </h2>
          <p className="text-[11px] text-kb-muted">
            Real Sportmonks schedule with date, IST time, and venue
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          aria-label="Refresh live and upcoming matches"
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-kb-border bg-kb-card px-2.5 text-[11px] font-semibold text-kb-text hover:bg-kb-surface disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh
        </button>
      </div>

      {/* Currently Live */}
      {live.length > 0 ? (
        <div className="space-y-2">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-red-600 dark:text-red-400">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            In Play ({live.length})
          </h3>
          <HorizontalSlider ariaLabel="In-play matches slider">
            {live.map((m) => (
              <div
                key={m.id}
                className="w-[85vw] max-w-[300px] shrink-0 snap-start sm:w-auto sm:max-w-none"
              >
                <LiveMatchCard match={m} />
              </div>
            ))}
          </HorizontalSlider>
        </div>
      ) : null}

      {/* Upcoming list with date, IST time & venue */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-kb-text">
            Upcoming Schedule ({upcoming.length})
          </h3>
          <Link
            href="/upcoming"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-kb-primary hover:underline"
          >
            Full schedule
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        {loading && upcoming.length === 0 ? (
          <div className="space-y-2" role="status" aria-label="Loading upcoming schedule">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 animate-pulse rounded-xl bg-kb-card" />
            ))}
          </div>
        ) : upcoming.length === 0 ? (
          <p className="rounded-xl border border-dashed border-kb-border bg-kb-card p-4 text-center text-xs text-kb-muted">
            No upcoming fixtures returned by Sportmonks right now.
          </p>
        ) : (
          <ul className="divide-y divide-kb-border overflow-hidden rounded-xl border border-kb-border bg-kb-card">
            {upcoming.map((m, idx) => {
              const countdown = formatCountdown(m.startingAt, nowMs)
              const isSelected = selectedMatchId === m.id
              const inner = (
                <>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {idx === 0 ? (
                        <span className="shrink-0 rounded bg-[#1677C8] px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">
                          Next
                        </span>
                      ) : null}
                      <div className="inline-flex items-center gap-1.5">
                        <TeamLogo
                          name={m.localTeam.name}
                          code={m.localTeam.code}
                          imagePath={m.localTeam.imagePath}
                        />
                        <span className="text-xs font-extrabold text-kb-text">
                          {m.localTeam.code || m.localTeam.name}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold uppercase text-kb-muted">vs</span>
                      <div className="inline-flex items-center gap-1.5">
                        <TeamLogo
                          name={m.visitorTeam.name}
                          code={m.visitorTeam.code}
                          imagePath={m.visitorTeam.imagePath}
                        />
                        <span className="text-xs font-extrabold text-kb-text">
                          {m.visitorTeam.code || m.visitorTeam.name}
                        </span>
                      </div>
                      <span className="truncate text-[10px] font-semibold uppercase text-kb-muted">
                        · {[m.round, m.league].filter(Boolean).join(' · ')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-kb-muted">
                      <span className="inline-flex items-center gap-1 font-medium text-kb-text">
                        <Calendar className="h-3 w-3 text-kb-primary" aria-hidden="true" />
                        {formatIstDateTime(m.startingAt)}
                      </span>
                      {m.venue ? (
                        <span className="inline-flex min-w-0 items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{m.venue}</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {countdown ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-kb-surface px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-kb-primary">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {countdown}
                      </span>
                    ) : null}
                    <span className="text-[10px] font-bold text-kb-primary sm:hidden">
                      Squads / XI
                    </span>
                    <ArrowRight className="h-4 w-4 text-kb-primary" aria-hidden="true" />
                  </div>
                </>
              )
              const rowClass = `flex w-full flex-col gap-1.5 px-3 py-2.5 text-left transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-3 ${
                isSelected ? 'bg-kb-surface' : 'hover:bg-kb-surface/60'
              }`
              return (
                <li key={m.id}>
                  {onSelectMatch ? (
                    <button
                      type="button"
                      onClick={() => onSelectMatch(m.id)}
                      aria-pressed={isSelected}
                      className={rowClass}
                    >
                      {inner}
                    </button>
                  ) : (
                    <Link href={`/match?id=${m.id}`} className={rowClass}>
                      {inner}
                    </Link>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
