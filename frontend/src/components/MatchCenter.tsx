'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Calendar, Clock, Radio, Trophy } from 'lucide-react'
import { DEFAULT_MATCH_ID } from '@/lib/config'
import { ApiClientError, getBalls, getCricketLive, getLeaderboard, getMatch } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useMatchSocket } from '@/lib/useMatchSocket'
import { AskPanel } from './AskPanel'
import { BallFeed } from './BallFeed'
import { ALL_TABS, SIDE_TABS, TabBar, type TabId } from './BottomTabs'
import { ChatPanel } from './ChatPanel'
import { LeaderboardPanel } from './LeaderboardPanel'
import { LiveFixturesPanel } from './LiveFixturesPanel'
import { LiveMatchDetailsPanel } from './LiveMatchDetailsPanel'
import { PredictPanel } from './PredictPanel'
import { RealScoresStrip } from './RealScoresStrip'
import { Scoreboard } from './Scoreboard'
import type { LeaderboardEntry, MatchDto, OpenOverDto } from '@/lib/types'

const STANDBY_COPY: Record<TabId, { title: string; body: string }> = {
  live: {
    title: 'Live commentary is off — no match is live',
    body: 'Ball-by-ball commentary appears automatically only when a real match is in play.',
  },
  predict: {
    title: 'Predictions open during live matches',
    body: 'Over predictions activate automatically as soon as a live match starts.',
  },
  table: {
    title: 'Live table opens during live matches',
    body: 'Match leaderboard & fan rankings activate while a match is live. You can still view tournament points tables under Series.',
  },
  chat: {
    title: 'Live fan chat opens during live matches',
    body: 'Chat is active only while a real match is live.',
  },
  ask: {
    title: 'Ask opens during live matches',
    body: 'Ask questions about the live match once play begins.',
  },
}

function LiveFeatureStandby({ tab, testId }: { tab: TabId; testId?: string }) {
  const copy = STANDBY_COPY[tab]
  return (
    <section
      data-testid={testId}
      className="rounded-xl border border-dashed border-kb-border bg-kb-card p-6 text-center shadow-xs"
    >
      <span className="mx-auto inline-flex h-10 w-10 items-center justify-center rounded-full bg-kb-surface text-kb-primary">
        {tab === 'table' ? (
          <Trophy className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Radio className="h-5 w-5" aria-hidden="true" />
        )}
      </span>
      <h2 className="mt-3 text-sm font-extrabold text-kb-text sm:text-base">{copy.title}</h2>
      <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-kb-muted">{copy.body}</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <Link
          href="/upcoming"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1677C8] px-3.5 text-xs font-bold text-white hover:bg-[#1262A8]"
        >
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          Upcoming Matches
        </Link>
        <Link
          href="/results"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-kb-border bg-kb-surface px-3.5 text-xs font-bold text-kb-text hover:bg-kb-bg"
        >
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          Recent Results
        </Link>
        {tab === 'table' ? (
          <Link
            href="/series"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-kb-border bg-kb-surface px-3.5 text-xs font-bold text-kb-primary hover:bg-kb-bg"
          >
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            Series Points Tables
          </Link>
        ) : null}
      </div>
    </section>
  )
}

export function MatchCenter({ matchId = DEFAULT_MATCH_ID }: { matchId?: string }) {
  const { user, token, clearSession } = useAuth()
  const [activeTab, setActiveTab] = useState<TabId>('live')

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get('tab')
    if (param === 'live' || param === 'predict' || param === 'table' || param === 'chat' || param === 'ask') {
      setActiveTab(param)
    }
  }, [])
  const [selectedFixtureId, setSelectedFixtureId] = useState<number | null>(null)
  const [hasRealLiveMatch, setHasRealLiveMatch] = useState<boolean>(false)
  const [match, setMatch] = useState<MatchDto | null>(null)
  const [initialOpenOvers, setInitialOpenOvers] = useState<OpenOverDto[]>([])
  const [initialLeaderboard, setInitialLeaderboard] = useState<LeaderboardEntry[]>([])
  const [leaderboardScope, setLeaderboardScope] = useState<'cycle' | 'all'>('all')
  const [loadingMatch, setLoadingMatch] = useState(true)
  const [matchError, setMatchError] = useState<string | null>(null)
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true)
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null)

  const socket = useMatchSocket(matchId)
  const { seedBalls } = socket

  const checkRealLive = useCallback(async () => {
    try {
      const liveRes = await getCricketLive()
      setHasRealLiveMatch(liveRes.matches.some((m) => m.live))
    } catch {
      // On network failure, keep conservative false so fake/stale replay never pretends to be live.
    }
  }, [])

  const fetchMatchAndBalls = useCallback(async () => {
    setLoadingMatch(true)
    setMatchError(null)
    try {
      const [detail, ballsRes] = await Promise.all([
        getMatch(matchId),
        getBalls(matchId, 0, undefined, 60),
      ])
      setMatch(detail.match)
      setInitialOpenOvers(detail.openOvers)
      seedBalls(ballsRes.balls, detail.match.lastSeq)
    } catch (err) {
      setMatchError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not load live match data. Will keep trying via WebSocket.',
      )
    } finally {
      setLoadingMatch(false)
    }
  }, [matchId, seedBalls])

  const fetchLeaderboard = useCallback(async (scope: 'cycle' | 'all' = leaderboardScope) => {
    setLoadingLeaderboard(true)
    setLeaderboardError(null)
    try {
      const res = await getLeaderboard(matchId, undefined, scope)
      setInitialLeaderboard(res.leaderboard)
    } catch (err) {
      setLeaderboardError(
        err instanceof ApiClientError ? err.message : 'Could not load leaderboard.',
      )
    } finally {
      setLoadingLeaderboard(false)
    }
  }, [matchId, leaderboardScope])

  useEffect(() => {
    void checkRealLive()
    const poll = setInterval(() => void checkRealLive(), 60_000)
    return () => clearInterval(poll)
  }, [checkRealLive])

  useEffect(() => {
    void fetchMatchAndBalls()
  }, [fetchMatchAndBalls])

  useEffect(() => {
    void fetchLeaderboard(leaderboardScope)
  }, [fetchLeaderboard, leaderboardScope])

  // Prefer live WebSocket updates for current cycle; show historical API response for All-Time.
  const openOvers = socket.openOvers ?? initialOpenOvers
  const leaderboard =
    leaderboardScope === 'all' ? initialLeaderboard : (socket.leaderboard ?? initialLeaderboard)
  const desktopSideTab: TabId = activeTab === 'live' ? 'predict' : activeTab
  const interactiveLive = true

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip bg-slate-50/70 text-kb-text dark:bg-kb-bg">
      {/* Polite ARIA live region for key moments (wickets, boundaries, over summaries) */}
      <div
        className="sr-only"
        aria-live="polite"
        aria-atomic="true"
        data-testid="live-announcement"
      >
        {socket.announcement}
      </div>

      <Scoreboard
        match={match}
        score={socket.score}
        connectionStatus={socket.connectionStatus}
        isLoading={loadingMatch}
        isRealMatchLive={interactiveLive}
        user={user}
        token={token}
        onSignOut={clearSession}
        onRetryConnection={socket.retryNow}
      />

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl flex-1 px-3 pt-3 pb-20 sm:px-4 md:pb-8"
      >
        {/* Clear source badge so fans always distinguish real vs always-live demo simulator */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-kb-border bg-kb-card px-3.5 py-2.5 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                hasRealLiveMatch
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  hasRealLiveMatch ? 'animate-pulse bg-emerald-500' : 'animate-pulse bg-sky-500'
                }`}
                aria-hidden="true"
              />
              {hasRealLiveMatch ? 'Real Live Match Active' : 'Always-Live Demo Match'}
            </span>
            <span className="text-kb-muted">
              {hasRealLiveMatch
                ? 'Streaming live deliveries from Sportmonks with predictions, chat & AI Ask.'
                : 'No real match is in play right now — interactive simulated feed keeps commentary, predictions, chat & Ask AI active 24×7.'}
            </span>
          </div>
          <Link
            href="/upcoming"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-kb-border bg-kb-surface px-2.5 py-1 text-[11px] font-bold text-kb-primary transition hover:border-kb-primary/50"
          >
            <Calendar className="h-3 w-3" aria-hidden="true" />
            Upcoming
          </Link>
        </div>

        {/* Mobile (< 768px): single active tab panel */}
        <div className="md:hidden">
          {!interactiveLive ? (
            <LiveFeatureStandby tab={activeTab} testId="live-standby-mobile" />
          ) : (
            <>
              {activeTab === 'live' ? (
                <BallFeed
                  balls={socket.balls}
                  summary={socket.summary}
                  isLoading={loadingMatch}
                  error={matchError}
                  onRetry={() => void fetchMatchAndBalls()}
                />
              ) : null}
              {activeTab === 'predict' ? (
                <PredictPanel
                  matchId={matchId}
                  match={match}
                  score={socket.score ?? match?.score ?? null}
                  openOvers={openOvers}
                  isLoading={loadingMatch}
                  error={matchError}
                  user={user}
                  token={token}
                />
              ) : null}
              {activeTab === 'table' ? (
                <LeaderboardPanel
                  entries={leaderboard}
                  isLoading={loadingLeaderboard}
                  error={leaderboardError}
                  currentUser={user}
                  onRefresh={() => void fetchLeaderboard(leaderboardScope)}
                  scope={leaderboardScope}
                  onScopeChange={setLeaderboardScope}
                  onGoToPredict={() => setActiveTab('predict')}
                />
              ) : null}
              {activeTab === 'chat' ? (
                <ChatPanel
                  matchId={matchId}
                  messages={socket.chatMessages}
                  user={user}
                  token={token}
                  onMessageSent={socket.addChatMessage}
                />
              ) : null}
              {activeTab === 'ask' ? (
                <AskPanel matchId={matchId} user={user} token={token} />
              ) : null}
            </>
          )}
        </div>

        {/* Tablet & Desktop (>= 768px): Feed on the left, tabbed side panels on the right */}
        <div className="hidden md:grid md:grid-cols-12 md:items-start md:gap-5">
          <div className="md:col-span-7">
            {interactiveLive ? (
              <BallFeed
                balls={socket.balls}
                summary={socket.summary}
                isLoading={loadingMatch}
                error={matchError}
                onRetry={() => void fetchMatchAndBalls()}
              />
            ) : (
              <LiveFeatureStandby tab="live" testId="live-standby-commentary" />
            )}
          </div>
          <div className="md:sticky md:top-[108px] md:col-span-5 md:space-y-3">
            <TabBar
              tabs={SIDE_TABS}
              activeTab={desktopSideTab}
              onChange={setActiveTab}
              ariaLabel="Match interactive panels"
              variant="segmented"
              idPrefix="side"
            />
            {!interactiveLive ? (
              <LiveFeatureStandby tab={desktopSideTab} testId="live-standby-panel" />
            ) : (
              <>
                {desktopSideTab === 'predict' ? (
                  <PredictPanel
                    matchId={matchId}
                    match={match}
                    score={socket.score ?? match?.score ?? null}
                    openOvers={openOvers}
                    isLoading={loadingMatch}
                    error={matchError}
                    user={user}
                    token={token}
                  />
                ) : null}
                {desktopSideTab === 'table' ? (
                  <LeaderboardPanel
                    entries={leaderboard}
                    isLoading={loadingLeaderboard}
                    error={leaderboardError}
                    currentUser={user}
                    onRefresh={() => void fetchLeaderboard(leaderboardScope)}
                    scope={leaderboardScope}
                    onScopeChange={setLeaderboardScope}
                    onGoToPredict={() => setActiveTab('predict')}
                  />
                ) : null}
                {desktopSideTab === 'chat' ? (
                  <ChatPanel
                    matchId={matchId}
                    messages={socket.chatMessages}
                    user={user}
                    token={token}
                    onMessageSent={socket.addChatMessage}
                  />
                ) : null}
                {desktopSideTab === 'ask' ? (
                  <AskPanel matchId={matchId} user={user} token={token} />
                ) : null}
              </>
            )}
          </div>
        </div>

        {/* Real Sportmonks schedule & squads placed cleanly below the live match centre */}
        <div className={activeTab === 'live' ? 'mt-6 space-y-4' : 'mt-6 hidden space-y-4 md:block'}>
          <RealScoresStrip />
          <LiveFixturesPanel
            selectedMatchId={selectedFixtureId}
            onSelectMatch={(id) => {
              setSelectedFixtureId(id)
              document
                .getElementById('live-match-details-panel')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
          />
          <LiveMatchDetailsPanel
            externalMatchId={selectedFixtureId}
            onSelectedIdChange={setSelectedFixtureId}
          />
        </div>
      </main>

      {/* Mobile bottom tabs (52px high >= 44px requirement) */}
      <TabBar
        tabs={ALL_TABS}
        activeTab={activeTab}
        onChange={setActiveTab}
        ariaLabel="Match sections"
        variant="bottom"
        idPrefix="bottom"
      />
    </div>
  )
}
