'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Home, LogIn, LogOut, Pause, Play, RefreshCw, StepForward, Wifi, WifiOff } from 'lucide-react'
import { ApiClientError, simulate } from '@/lib/api'
import { ThemeToggle } from './ThemeToggle'
import type { ConnectionStatus } from '@/lib/useMatchSocket'
import type { MatchDto, ScoreDto, SimulateRequest, UserDto } from '@/lib/types'

interface ScoreboardProps {
  match: MatchDto | null
  score: ScoreDto | null
  connectionStatus: ConnectionStatus
  isLoading: boolean
  isRealMatchLive?: boolean
  user: UserDto | null
  token: string | null
  onSignOut: () => void
  onRetryConnection: () => void
}

const STATUS_META: Record<
  ConnectionStatus,
  { label: string; dotClass: string; showWifiOff: boolean }
> = {
  connected: { label: 'Connected', dotClass: 'bg-emerald-400', showWifiOff: false },
  connecting: { label: 'Connecting', dotClass: 'bg-amber-300 animate-pulse', showWifiOff: false },
  reconnecting: {
    label: 'Reconnecting',
    dotClass: 'bg-amber-400 animate-pulse',
    showWifiOff: true,
  },
  offline: { label: 'Offline', dotClass: 'bg-red-400', showWifiOff: true },
}

export function Scoreboard({
  match,
  score,
  connectionStatus,
  isLoading,
  isRealMatchLive = true,
  user,
  token,
  onSignOut,
  onRetryConnection,
}: ScoreboardProps) {
  const [simBusy, setSimBusy] = useState(false)
  const [simFeedback, setSimFeedback] = useState<string | null>(null)
  const [simError, setSimError] = useState<string | null>(null)

  const displayScore = score ?? match?.score ?? null
  const battingTeam = match
    ? match.innings === 1
      ? match.teams[0]
      : match.teams[1]
    : null
  const bowlingTeam = match
    ? match.innings === 1
      ? match.teams[1]
      : match.teams[0]
    : null
  const conn = STATUS_META[connectionStatus]

  const runSimulate = async (action: NonNullable<SimulateRequest['action']>) => {
    if (!token || !match) return
    setSimBusy(true)
    setSimError(null)
    setSimFeedback(null)
    try {
      const res = await simulate(match.id, { action }, token)
      setSimFeedback(
        action === 'ball'
          ? `Sent ball #${res.seq}`
          : action === 'pause'
            ? 'Paused'
            : 'Resumed',
      )
    } catch (err) {
      setSimError(err instanceof ApiClientError ? err.message : 'Simulation request failed.')
    } finally {
      setSimBusy(false)
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-gradient-to-r from-[#0b2545] via-[#123866] to-[#0e5aa7] text-white shadow-md">
      <div className="mx-auto max-w-6xl px-3 py-2.5 sm:px-4">
        {/* Top row: brand, live status, auth */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/"
              aria-label="Back to Home dashboard"
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-bold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <Home className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Home</span>
            </Link>
            <span className="truncate text-xs font-extrabold tracking-wide uppercase text-sky-100">
              Krikbuzz Live
            </span>
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                !isRealMatchLive || match?.status === 'completed'
                  ? 'bg-slate-700/90 text-slate-100'
                  : 'bg-red-600 text-white shadow-xs'
              }`}
              data-testid="scoreboard-status-badge"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  !isRealMatchLive || match?.status === 'completed'
                    ? 'bg-slate-300'
                    : 'animate-pulse bg-white'
                }`}
                aria-hidden="true"
              />
              {!isRealMatchLive ? 'No Live Match' : match?.status === 'completed' ? 'Final' : 'Live'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <ThemeToggle className="!min-h-[34px] !min-w-[34px] !border-white/25 !bg-white/10 !text-white hover:!bg-white/20" />
            {user ? (
              <div className="flex items-center gap-1.5">
                <span className="max-w-[96px] truncate text-xs font-medium text-sky-50 sm:max-w-[140px]">
                  {user.name}
                  {user.role === 'admin' ? ' (Admin)' : ''}
                </span>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-white/25 bg-white/10 px-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
                  aria-label="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white px-3 text-xs font-bold text-[#0b2545] shadow-xs transition hover:bg-sky-50"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Sign in
              </Link>
            )}
          </div>
        </div>

        {/* Main score row — only show live score when a real match is in progress */}
        <div className="mt-1.5 flex items-baseline justify-between gap-3">
          <div className="min-w-0">
            {!isRealMatchLive ? (
              <p className="text-sm font-bold text-white" data-testid="scoreboard-idle-msg">
                No match is live right now
              </p>
            ) : isLoading && !displayScore ? (
              <div className="flex items-center gap-2 py-0.5" role="status" aria-label="Loading score">
                <span className="h-6 w-28 animate-pulse rounded bg-white/20" />
                <span className="h-4 w-16 animate-pulse rounded bg-white/15" />
              </div>
            ) : displayScore ? (
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="truncate text-sm font-bold tracking-wide uppercase text-sky-50">
                  {battingTeam ?? 'DEMO'}
                </span>
                <span
                  className="text-2xl font-extrabold leading-none tracking-tight tabular-nums text-white"
                  data-testid="scoreboard-score"
                >
                  {displayScore.runs}/{displayScore.wickets}
                </span>
                <span
                  className="text-sm font-semibold tabular-nums text-sky-100"
                  data-testid="scoreboard-overs"
                >
                  ({displayScore.overs})
                </span>
              </div>
            ) : (
              <p className="text-sm font-semibold text-sky-100">Waiting for match data…</p>
            )}
          </div>

          <div className="shrink-0 text-right">
            {isRealMatchLive && displayScore ? (
              <p
                className="inline-flex items-center rounded-lg border border-white/15 bg-white/10 px-2 py-0.5 text-xs font-bold tabular-nums text-sky-50 backdrop-blur-sm"
                data-testid="scoreboard-rr"
              >
                RR {displayScore.runRate}
              </p>
            ) : null}
          </div>
        </div>

        {/* Bottom meta row: matchup/target + connection status */}
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-sky-100">
          <div className="min-w-0 truncate">
            {!isRealMatchLive ? (
              <span>Live commentary, Predict, Table, Chat &amp; Ask activate when play starts</span>
            ) : match ? (
              <>
                <span className="font-medium">vs {bowlingTeam}</span>
                <span aria-hidden="true"> · </span>
                <span>Inn {match.innings}</span>
                {match.innings === 2 && match.target !== null ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-semibold tabular-nums text-white">
                      Target {match.target}
                    </span>
                  </>
                ) : null}
              </>
            ) : (
              <span>Live T20 Match Centre</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5" role="status" aria-live="polite">
            <span className={`h-2 w-2 rounded-full ${conn.dotClass}`} aria-hidden="true" />
            {conn.showWifiOff ? (
              <WifiOff className="h-3 w-3 text-amber-200" aria-hidden="true" />
            ) : (
              <Wifi className="h-3 w-3 text-sky-200" aria-hidden="true" />
            )}
            <span className="font-medium" data-testid="connection-status">
              {conn.label}
            </span>
            {connectionStatus === 'reconnecting' || connectionStatus === 'offline' ? (
              <button
                type="button"
                onClick={onRetryConnection}
                className="ml-0.5 inline-flex items-center rounded p-1 text-sky-100 hover:bg-white/15 hover:text-white"
                aria-label="Reconnect now"
                title="Reconnect now"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Admin-only Simulate control */}
        {user?.role === 'admin' ? (
          <div
            className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/25 pt-2"
            data-testid="admin-simulate-controls"
          >
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-100">
              Admin Simulate
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={simBusy || !match}
                onClick={() => runSimulate('ball')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-md bg-white px-2.5 text-xs font-bold text-[#1677C8] hover:bg-sky-50 disabled:opacity-60"
              >
                <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
                Ball
              </button>
              <button
                type="button"
                disabled={simBusy || !match}
                onClick={() => runSimulate('pause')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-sky-200/60 bg-white/10 px-2.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-60"
              >
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                Pause
              </button>
              <button
                type="button"
                disabled={simBusy || !match}
                onClick={() => runSimulate('resume')}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-sky-200/60 bg-white/10 px-2.5 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Resume
              </button>
            </div>
            {simFeedback ? (
              <span className="text-[11px] font-medium text-sky-100">{simFeedback}</span>
            ) : null}
            {simError ? (
              <span className="text-[11px] font-medium text-red-200" role="alert">
                {simError}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </header>
  )
}
