'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, Radio, RefreshCw } from 'lucide-react'
import {
  ApiClientError,
  getCricketLive,
  getCricketResults,
  getCricketSeries,
  getCricketUpcoming,
} from '@/lib/api'
import { formatIstDateTime } from '@/lib/cricket-format'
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
    return () => clearInterval(tick)
  }, [loadAll])

  const anyLoading = live.loading || results.loading || upcoming.loading || series.loading
  const sortedSeries = [...series.items].sort((a, b) => {
    const aIpl = isIplLeague(a) ? 0 : a.type === 'league' ? 1 : 2
    const bIpl = isIplLeague(b) ? 0 : b.type === 'league' ? 1 : 2
    return aIpl - bIpl
  })
  const hasIplSeries = series.items.some(isIplLeague)

  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 space-y-8 px-3 py-5 sm:px-4 sm:py-6"
      >
        {/* Crisp top intro + Live Hub CTA */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-kb-border bg-kb-surface p-5">
          <div className="min-w-0 max-w-2xl">
            <h1 className="text-2xl font-extrabold tracking-tight text-kb-text sm:text-3xl">
              Real-Time Cricket Intelligence
            </h1>
            <p className="mt-1 text-sm text-kb-muted">
              Verified Sportmonks scores, results, upcoming IST fixtures, and interactive match-day chat, predictions, and Ask.
            </p>
            {updatedAt ? (
              <p className="mt-2 text-[11px] font-medium text-kb-muted">
                Last updated: {formatIstDateTime(updatedAt)}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/live"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1677C8] px-4 text-sm font-bold text-white transition-colors hover:bg-[#125F9E]"
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              Open Live Hub
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              disabled={anyLoading}
              onClick={() => void loadAll()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-kb-border bg-kb-card px-3.5 text-sm font-semibold text-kb-text transition-colors hover:bg-kb-bg disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${anyLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </section>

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
          emptyDescription="When a supported match is in play, it appears here automatically."
          emptyAction={
            <Link
              href="/live"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1677C8] px-3.5 text-xs font-bold text-white hover:bg-[#125F9E]"
            >
              Go to Interactive Live Hub
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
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
