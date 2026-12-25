'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Calendar, Clock, MapPin, Radio, RefreshCw } from 'lucide-react'
import {
  ApiClientError,
  getCricketLive,
  getCricketResults,
  getCricketSeries,
  getCricketUpcoming,
} from '@/lib/api'
import { formatCountdown, formatIstDateTime } from '@/lib/cricket-format'
import type { LeagueDto, RealFixtureSummaryDto } from '@/lib/types'
import {
  IplAccessNoticeCard,
  LiveMatchCard,
  MatchSection,
  ResultMatchCard,
  SeriesCard,
  UpcomingMatchCard,
  isIplLeague,
} from './MatchCards'
import { HorizontalSlider } from './HorizontalSlider'
import { HomeLiveWidget } from './HomeLiveWidget'
import { SiteHeader } from './SiteHeader'

interface SectionState<T> {
  items: T[]
  loading: boolean
  error: string | null
}

const initial = <T,>(): SectionState<T> => ({ items: [], loading: true, error: null })

export function HomeDashboard() {
  const [live, setLive] = useState<SectionState<RealFixtureSummaryDto>>(initial)
  const [results, setResults] = useState<SectionState<RealFixtureSummaryDto>>(initial)
  const [upcoming, setUpcoming] = useState<SectionState<RealFixtureSummaryDto>>(initial)
  const [series, setSeries] = useState<SectionState<LeagueDto>>(initial)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const loadAll = useCallback(async () => {
    setLive((s) => ({ ...s, loading: true, error: null }))
    setResults((s) => ({ ...s, loading: true, error: null }))
    setUpcoming((s) => ({ ...s, loading: true, error: null }))
    setSeries((s) => ({ ...s, loading: true, error: null }))

    const [liveRes, resultsRes, upcomingRes, seriesRes] = await Promise.allSettled([
      getCricketLive(),
      getCricketResults({ limit: 6 }),
      getCricketUpcoming({ limit: 6 }),
      getCricketSeries(),
    ])

    if (liveRes.status === 'fulfilled') {
      setLive({
        items: liveRes.value.matches,
        loading: false,
        error: liveRes.value.error ?? null,
      })
      setUpdatedAt(liveRes.value.updatedAt)
    } else {
      setLive({
        items: [],
        loading: false,
        error: liveRes.reason instanceof ApiClientError ? liveRes.reason.message : 'Unable to load live matches.',
      })
    }

    if (resultsRes.status === 'fulfilled') {
      setResults({
        items: resultsRes.value.matches,
        loading: false,
        error: resultsRes.value.error ?? null,
      })
    } else {
      setResults({
        items: [],
        loading: false,
        error: resultsRes.reason instanceof ApiClientError ? resultsRes.reason.message : 'Unable to load recent results.',
      })
    }

    if (upcomingRes.status === 'fulfilled') {
      setUpcoming({
        items: upcomingRes.value.matches,
        loading: false,
        error: upcomingRes.value.error ?? null,
      })
    } else {
      setUpcoming({
        items: [],
        loading: false,
        error: upcomingRes.reason instanceof ApiClientError ? upcomingRes.reason.message : 'Unable to load upcoming fixtures.',
      })
    }

    if (seriesRes.status === 'fulfilled') {
      setSeries({
        items: seriesRes.value.series,
        loading: false,
        error: seriesRes.value.error ?? null,
      })
    } else {
      setSeries({
        items: [],
        loading: false,
        error: seriesRes.reason instanceof ApiClientError ? seriesRes.reason.message : 'Unable to load series.',
      })
    }
  }, [])

  useEffect(() => {
    void loadAll()
    const tick = setInterval(() => setNowMs(Date.now()), 60_000)
    const nextUpcoming = upcoming.items[0] ?? null
  const nextCountdown = nextUpcoming ? formatCountdown(nextUpcoming.startingAt, nowMs) : null

  return () => clearInterval(tick)
  }, [loadAll])

  const anyLoading = live.loading || results.loading || upcoming.loading || series.loading
  const sortedSeries = [...series.items].sort((a, b) => {
    const aIpl = isIplLeague(a) ? 0 : a.type === 'league' ? 1 : 2
    const bIpl = isIplLeague(b) ? 0 : b.type === 'league' ? 1 : 2
    return aIpl - bIpl
  })
  const hasIplSeries = series.items.some(isIplLeague)

  const nextUpcoming = upcoming.items[0] ?? null
  const nextCountdown = nextUpcoming ? formatCountdown(nextUpcoming.startingAt, nowMs) : null

  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-4 sm:py-5"
      >
        {/* Compact top intro bar */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-kb-border bg-kb-surface/80 px-4 py-3.5">
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight text-kb-text sm:text-2xl">
              Real-Time Cricket Intelligence
            </h1>
            <p className="mt-0.5 text-xs text-kb-muted sm:text-sm">
              Live match commentary, predictions, chat, AI Ask & Sportmonks schedule.
              {updatedAt ? ` · Updated ${formatIstDateTime(updatedAt)}` : ''}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/live"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1677C8] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#125F9E] sm:text-sm"
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              Open Live Hub
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              disabled={anyLoading}
              onClick={() => void loadAll()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-kb-border bg-kb-card px-3 text-xs font-semibold text-kb-text transition-colors hover:bg-kb-bg disabled:opacity-60 sm:text-sm"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${anyLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </section>

        {/* Always-live match preview directly on home page (Real match when live, demo simulator 24x7) */}
        <HomeLiveWidget hasRealLiveMatch={live.items.some((m) => m.live)} />

        {/* A. Live Matches */}
        <MatchSection
          id="section-live"
          title="Live Matches"
          subtitle="Verified in-play fixtures from Sportmonks"
          viewAllHref="/live"
          loading={live.loading}
          error={live.error}
          onRetry={() => void loadAll()}
          emptyTitle="No matches are live right now"
          emptyDescription={
            nextUpcoming
              ? 'Next scheduled live match is shown below.'
              : 'When a supported match is in play, it appears here automatically.'
          }
          emptyAction={
            <div className="w-full text-left">
              {nextUpcoming ? (
                <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 rounded-xl border border-kb-border bg-kb-surface/60 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Next Live Match
                        {nextCountdown ? ` · Starts in ${nextCountdown}` : ''}
                      </span>
                      <span className="text-[11px] font-medium text-kb-muted">
                        {nextUpcoming.league}
                        {nextUpcoming.round ? ` · ${nextUpcoming.round}` : ''}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-1.5">
                        {nextUpcoming.localTeam.imagePath ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={nextUpcoming.localTeam.imagePath}
                            alt={nextUpcoming.localTeam.name}
                            className="h-7 w-7 rounded-full border border-kb-border bg-white object-cover"
                          />
                        ) : null}
                        <span className="text-sm font-extrabold text-kb-text">
                          {nextUpcoming.localTeam.name}
                        </span>
                      </div>
                      <span className="text-[11px] font-bold uppercase text-kb-muted">vs</span>
                      <div className="flex items-center gap-1.5">
                        {nextUpcoming.visitorTeam.imagePath ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={nextUpcoming.visitorTeam.imagePath}
                            alt={nextUpcoming.visitorTeam.name}
                            className="h-7 w-7 rounded-full border border-kb-border bg-white object-cover"
                          />
                        ) : null}
                        <span className="text-sm font-extrabold text-kb-text">
                          {nextUpcoming.visitorTeam.name}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-kb-muted">
                      <span className="inline-flex items-center gap-1 font-semibold text-kb-text">
                        <Calendar className="h-3.5 w-3.5 text-kb-primary" aria-hidden="true" />
                        {formatIstDateTime(nextUpcoming.startingAt)}
                      </span>
                      {nextUpcoming.venue ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-kb-primary" aria-hidden="true" />
                          {nextUpcoming.venue}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-2 md:flex-col">
                    <Link
                      href={`/match?id=${nextUpcoming.id}`}
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#1677C8] px-3.5 text-xs font-bold text-white hover:bg-[#125F9E]"
                    >
                      View Match Details
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/live"
                      className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-kb-border bg-kb-card px-3.5 text-xs font-semibold text-kb-text hover:bg-kb-bg"
                    >
                      Interactive Live Hub
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="text-center">
                  <Link
                    href="/live"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1677C8] px-3.5 text-xs font-bold text-white hover:bg-[#125F9E]"
                  >
                    Go to Interactive Live Hub
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}
            </div>
          }
        >
          {live.items.length > 0 ? (
            <HorizontalSlider ariaLabel="Live matches slider">
              {live.items.map((m) => (
                <div key={m.id} className="w-[85vw] max-w-[320px] shrink-0 snap-start sm:w-auto sm:max-w-none">
                  <LiveMatchCard match={m} />
                </div>
              ))}
            </HorizontalSlider>
          ) : null}
        </MatchSection>

        {/* B. Recent Results */}
        <MatchSection
          id="section-results"
          title="Recent Results"
          subtitle="Latest completed matches"
          viewAllHref="/results"
          loading={results.loading}
          error={results.error}
          onRetry={() => void loadAll()}
          emptyTitle="No recent results available"
          emptyDescription="Completed matches will appear here once returned by Sportmonks."
        >
          {results.items.length > 0 ? (
            <HorizontalSlider ariaLabel="Recent results slider">
              {results.items.map((m) => (
                <div key={m.id} className="w-[85vw] max-w-[320px] shrink-0 snap-start sm:w-auto sm:max-w-none">
                  <ResultMatchCard match={m} />
                </div>
              ))}
            </HorizontalSlider>
          ) : null}
        </MatchSection>

        {/* C. Upcoming Fixtures */}
        <MatchSection
          id="section-upcoming"
          title="Upcoming Fixtures"
          subtitle="Scheduled start times in Asia/Kolkata (IST)"
          viewAllHref="/upcoming"
          loading={upcoming.loading}
          error={upcoming.error}
          onRetry={() => void loadAll()}
          emptyTitle="No upcoming fixtures scheduled"
          emptyDescription="Upcoming matches will appear here once scheduled in your Sportmonks plan."
        >
          {upcoming.items.length > 0 ? (
            <HorizontalSlider ariaLabel="Upcoming fixtures slider">
              {upcoming.items.map((m) => (
                <div key={m.id} className="w-[85vw] max-w-[320px] shrink-0 snap-start sm:w-auto sm:max-w-none">
                  <UpcomingMatchCard match={m} nowMs={nowMs} />
                </div>
              ))}
            </HorizontalSlider>
          ) : null}
        </MatchSection>

        {/* D. Featured Series */}
        <MatchSection
          id="section-series"
          title="Featured Series"
          subtitle="Leagues and competitions included in your Sportmonks plan"
          viewAllHref="/series"
          loading={series.loading}
          error={series.error}
          onRetry={() => void loadAll()}
          emptyTitle="No series available"
          emptyDescription="Competitions returned by Sportmonks will appear here."
        >
          {sortedSeries.length > 0 ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {sortedSeries.map((s) => (
                  <SeriesCard key={s.id} series={s} />
                ))}
              </div>
              {!hasIplSeries ? <IplAccessNoticeCard /> : null}
            </div>
          ) : null}
        </MatchSection>
      </main>

      <footer className="border-t border-kb-border bg-kb-surface/40 py-5 text-center text-xs text-kb-muted">
        Krikbuzz Live · Real cricket data powered by Sportmonks API v2.0
      </footer>
    </div>
  )
}
