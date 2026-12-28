'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Radio,
  RefreshCw,
  Trophy,
} from 'lucide-react'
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
  TeamLogo,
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
        error:
          liveRes.reason instanceof ApiClientError
            ? liveRes.reason.message
            : 'Unable to load live matches.',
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
        error:
          resultsRes.reason instanceof ApiClientError
            ? resultsRes.reason.message
            : 'Unable to load recent results.',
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
        error:
          upcomingRes.reason instanceof ApiClientError
            ? upcomingRes.reason.message
            : 'Unable to load upcoming fixtures.',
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
        error:
          seriesRes.reason instanceof ApiClientError
            ? seriesRes.reason.message
            : 'Unable to load series.',
      })
    }
  }, [])

  useEffect(() => {
    void loadAll()
    const tick = setInterval(() => setNowMs(Date.now()), 60_000)
    return () => clearInterval(tick)
  }, [loadAll])

  const anyLoading = live.loading || results.loading || upcoming.loading || series.loading
  const hasRealLiveMatch = live.items.some((m) => m.live)
  const sortedSeries = [...series.items].sort((a, b) => {
    const aIpl = isIplLeague(a) ? 0 : a.type === 'league' ? 1 : 2
    const bIpl = isIplLeague(b) ? 0 : b.type === 'league' ? 1 : 2
    return aIpl - bIpl
  })
  const hasIplSeries = series.items.some(isIplLeague)

  const nextUpcoming = upcoming.items[0] ?? null
  const nextCountdown = nextUpcoming ? formatCountdown(nextUpcoming.startingAt, nowMs) : null

  const quickNavCards = [
    {
      href: '#section-live',
      label: 'Live',
      value: live.loading ? '—' : live.items.length > 0 ? `${live.items.length} Live` : 'Standby',
      hint: 'Sportmonks feed',
      icon: Radio,
      accent: live.items.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-kb-primary',
    },
    {
      href: '#section-results',
      label: 'Results',
      value: results.loading ? '—' : `${results.items.length} Matches`,
      hint: 'Latest scorecards',
      icon: CheckCircle2,
      accent: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      href: '#section-upcoming',
      label: 'Upcoming',
      value: upcoming.loading ? '—' : `${upcoming.items.length} Scheduled`,
      hint: nextCountdown ? `Next in ${nextCountdown}` : 'IST times',
      icon: Calendar,
      accent: 'text-amber-600 dark:text-amber-400',
    },
    {
      href: '#section-series',
      label: 'Series',
      value: series.loading ? '—' : `${series.items.length} Active`,
      hint: 'Leagues & tables',
      icon: Trophy,
      accent: 'text-sky-600 dark:text-sky-400',
    },
  ] as const

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50/70 text-kb-text dark:bg-kb-bg">
      <SiteHeader />

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 py-4 sm:space-y-8 sm:px-4 sm:py-6"
      >
        {/* Unified Broadcast Hero + Embedded Live Match Centre */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b2545] via-[#123866] to-[#0e5aa7] p-5 text-white shadow-[0_20px_50px_-24px_rgba(11,37,69,0.55)] sm:p-7 lg:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-28 -right-20 h-72 w-72 rounded-full bg-sky-300/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-16 h-64 w-64 rounded-full bg-cyan-300/15 blur-3xl"
          />

          <div className="relative grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Hero copy & CTAs */}
            <div className="min-w-0 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-sky-100 backdrop-blur-sm">
                <Radio className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                <span>Real-Time Match Centre</span>
                {updatedAt ? (
                  <span className="hidden text-sky-200/80 sm:inline">
                    · Updated {formatIstDateTime(updatedAt)}
                  </span>
                ) : null}
              </div>

              <h1 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
                Real-Time Cricket Intelligence
              </h1>
              <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-sky-100/85 sm:text-[15px]">
                Ball-by-ball commentary, over predictions, moderated fan chat, grounded AI Q&amp;A,
                and verified Sportmonks fixtures in IST — built for mobile first.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Link
                  href="/live"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-white px-4 text-sm font-bold text-[#0b2545] shadow-sm transition hover:bg-sky-50"
                >
                  <Radio className="h-4 w-4 text-[#1677C8]" aria-hidden="true" />
                  Open Live Hub
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/upcoming"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                >
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                  Upcoming Schedule
                </Link>
                <button
                  type="button"
                  disabled={anyLoading}
                  onClick={() => void loadAll()}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 text-xs font-semibold text-sky-100 transition hover:bg-white/15 disabled:opacity-60 sm:text-sm"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${anyLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  Refresh
                </button>
              </div>
            </div>

            {/* Embedded Live Match Widget */}
            <div className="min-w-0 lg:col-span-5">
              <HomeLiveWidget hasRealLiveMatch={hasRealLiveMatch} variant="hero" />
            </div>
          </div>
        </section>

        {/* Compact Quick-Jump Overview Strip */}
        <section aria-label="Dashboard overview" className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          {quickNavCards.map(({ href, label, value, hint, icon: Icon, accent }) => (
            <a
              key={href}
              href={href}
              className="group flex items-start gap-2.5 rounded-2xl border border-kb-border bg-kb-card p-3 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-kb-primary/50 hover:shadow-sm sm:gap-3 sm:p-4"
            >
              <span
                className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-kb-surface sm:h-9 sm:w-9 ${accent}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold uppercase tracking-wider text-kb-muted sm:text-[11px]">
                  {label}
                </p>
                <p className="mt-0.5 truncate text-sm font-extrabold tabular-nums text-kb-text sm:text-base">
                  {value}
                </p>
                <p className="truncate text-[11px] text-kb-muted">{hint}</p>
              </div>
            </a>
          ))}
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
          emptyDescription={
            nextUpcoming
              ? 'Next scheduled fixture is queued below — or jump into the 24×7 Live Hub.'
              : 'When a supported match is in play, it appears here automatically.'
          }
          emptyAction={
            nextUpcoming ? (
              <div className="flex flex-col gap-3.5 rounded-xl border border-kb-border bg-kb-surface/55 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Next Live Match
                      {nextCountdown ? ` · Starts in ${nextCountdown}` : ''}
                    </span>
                    <span className="truncate text-[11px] font-medium text-kb-muted">
                      {nextUpcoming.league}
                      {nextUpcoming.round ? ` · ${nextUpcoming.round}` : ''}
                    </span>
                  </div>

                  <div className="flex flex-col items-start gap-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                    <div className="flex items-center gap-1.5">
                      <TeamLogo
                        name={nextUpcoming.localTeam.name}
                        code={nextUpcoming.localTeam.code}
                        imagePath={nextUpcoming.localTeam.imagePath}
                      />
                      <span className="text-sm font-extrabold text-kb-text">
                        {nextUpcoming.localTeam.name}
                      </span>
                    </div>
                    <span className="rounded bg-kb-card px-1.5 py-0.5 text-[10px] font-bold uppercase text-kb-muted ring-1 ring-kb-border">
                      vs
                    </span>
                    <div className="flex items-center gap-1.5">
                      <TeamLogo
                        name={nextUpcoming.visitorTeam.name}
                        code={nextUpcoming.visitorTeam.code}
                        imagePath={nextUpcoming.visitorTeam.imagePath}
                      />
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

                <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                  <Link
                    href={`/match?id=${nextUpcoming.id}`}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-[#1677C8] px-4 text-xs font-bold whitespace-nowrap text-white shadow-2xs transition hover:bg-[#125F9E]"
                  >
                    View Match Details
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/live"
                    className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-kb-border bg-kb-card px-4 text-xs font-semibold whitespace-nowrap text-kb-text transition hover:bg-kb-bg"
                  >
                    Interactive Live Hub
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex justify-start md:justify-end">
                <Link
                  href="/live"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1677C8] px-4 text-xs font-bold text-white shadow-2xs transition hover:bg-[#125F9E]"
                >
                  Go to Interactive Live Hub
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            )
          }
        >
          {live.items.length > 0 ? (
            <HorizontalSlider ariaLabel="Live matches slider">
              {live.items.map((m) => (
                <div
                  key={m.id}
                  className="w-[85vw] max-w-[320px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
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
                <div
                  key={m.id}
                  className="w-[85vw] max-w-[320px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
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
                <div
                  key={m.id}
                  className="w-[85vw] max-w-[320px] shrink-0 snap-start sm:w-auto sm:max-w-none"
                >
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
            <div className="space-y-3.5">
              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {sortedSeries.map((s) => (
                  <SeriesCard key={s.id} series={s} />
                ))}
              </div>
              {!hasIplSeries ? <IplAccessNoticeCard /> : null}
            </div>
          ) : null}
        </MatchSection>
      </main>

      {/* Structured Footer */}
      <footer className="mt-4 border-t border-kb-border bg-kb-card/80">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2 sm:col-span-2 lg:col-span-1">
            <div className="inline-flex items-center gap-2 text-sm font-extrabold tracking-tight text-kb-text">
              <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <rect width="32" height="32" rx="8" fill="#1677C8" />
                <circle cx="16" cy="16" r="8" stroke="#FFFFFF" strokeWidth="2" />
                <path d="M11 11C14 14 14 18 11 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
                <path d="M21 11C18 14 18 18 21 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span>
                Krikbuzz <span className="text-kb-primary">Live</span>
              </span>
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-kb-muted">
              Mobile-first real-time cricket hub with WebSocket ball feeds, predictions, fan chat,
              grounded Ask AI, and verified Sportmonks data.
            </p>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-kb-text">Match Centre</p>
            <ul className="mt-2.5 space-y-1.5 text-xs text-kb-muted">
              <li><Link href="/live?tab=live" className="hover:text-kb-primary">Live Commentary</Link></li>
              <li><Link href="/live?tab=predict" className="hover:text-kb-primary">Over Predictions</Link></li>
              <li><Link href="/live?tab=chat" className="hover:text-kb-primary">Fan Chat</Link></li>
              <li><Link href="/live?tab=ask" className="hover:text-kb-primary">Ask AI</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-kb-text">Explore</p>
            <ul className="mt-2.5 space-y-1.5 text-xs text-kb-muted">
              <li><Link href="/results" className="hover:text-kb-primary">Results</Link></li>
              <li><Link href="/upcoming" className="hover:text-kb-primary">Upcoming (IST)</Link></li>
              <li><Link href="/series" className="hover:text-kb-primary">Series &amp; Tables</Link></li>
              <li><Link href="/rankings" className="hover:text-kb-primary">Rankings</Link></li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-kb-text">Account</p>
            <ul className="mt-2.5 space-y-1.5 text-xs text-kb-muted">
              <li><Link href="/auth" className="hover:text-kb-primary">Sign in / Sign up</Link></li>
              <li><Link href="/teams" className="hover:text-kb-primary">Teams</Link></li>
              <li><Link href="/players" className="hover:text-kb-primary">Players</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-kb-border/80 bg-kb-surface/35 py-3.5 text-center text-[11px] text-kb-muted">
          Krikbuzz Live · Real cricket data powered by Sportmonks API v2.0
        </div>
      </footer>
    </div>
  )
}
