'use client'

import { useState, type FormEvent } from 'react'
import { AlertCircle, CheckCircle2, Lock, Radio, Target } from 'lucide-react'
import { ApiClientError, submitPrediction } from '@/lib/api'
import { AuthNotice } from './AuthNotice'
import type { Bucket, MatchDto, OpenOverDto, PredictionDto, ScoreDto, UserDto } from '@/lib/types'

interface PredictPanelProps {
  matchId: string
  match?: MatchDto | null
  score?: ScoreDto | null
  openOvers: OpenOverDto[]
  isLoading: boolean
  error: string | null
  user: UserDto | null
  token: string | null
}

const BUCKET_OPTIONS: { value: Bucket; label: string; hint: string; pts: string }[] = [
  { value: '0-5', label: '0–5', hint: 'Quiet over', pts: 'Runs' },
  { value: '6-10', label: '6–10', hint: 'Steady over', pts: 'Runs' },
  { value: '11+', label: '11+', hint: 'Big over', pts: 'Runs' },
]

export function PredictPanel({
  matchId,
  match,
  score,
  openOvers,
  isLoading,
  error: loadError,
  user,
  token,
}: PredictPanelProps) {
  const [selectedOverKey, setSelectedOverKey] = useState<string | null>(null)
  const [bucket, setBucket] = useState<Bucket>('6-10')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isLockedError, setIsLockedError] = useState(false)
  const [predictions, setPredictions] = useState<PredictionDto[]>([])
  const [lastSaved, setLastSaved] = useState<PredictionDto | null>(null)

  const displayScore = score ?? match?.score ?? null
  const battingTeam = match
    ? match.innings === 1
      ? match.teams[0]
      : match.teams[1]
    : null

  const safeOpenOvers = Array.isArray(openOvers) ? openOvers : []
  const overKey = (o: OpenOverDto) => `${o.innings}-${o.over}`
  const activeOver =
    safeOpenOvers.find((o) => overKey(o) === selectedOverKey) ?? safeOpenOvers[0] ?? null

  const alreadyPredictedForActive = activeOver
    ? predictions.find(
        (p) => p.innings === activeOver.innings && p.over === activeOver.over,
      )
    : undefined

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!token || !activeOver) return
    setSubmitting(true)
    setSubmitError(null)
    setIsLockedError(false)
    setLastSaved(null)

    try {
      const res = await submitPrediction(
        matchId,
        { innings: activeOver.innings, over: activeOver.over, bucket },
        token,
      )
      setPredictions((prev) => {
        const filtered = prev.filter((p) => p.id !== res.prediction.id)
        return [res.prediction, ...filtered]
      })
      setLastSaved(res.prediction)
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setIsLockedError(true)
          setSubmitError(
            err.code === 'LOCKED'
              ? `Over ${activeOver.over} is locked because its first delivery has already started.`
              : err.message || 'This over is locked or you already submitted a prediction for it.',
          )
        } else {
          setSubmitError(err.message)
        }
      } else {
        setSubmitError('Could not submit prediction. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section id="panel-predict" aria-labelledby="predict-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="predict-heading" className="text-sm font-bold uppercase tracking-wide text-kb-text">
          Over Prediction
        </h2>
        <span className="rounded-full bg-kb-surface px-2 py-0.5 text-[10px] font-bold text-kb-primary">
          10 exact · 3 adjacent
        </span>
      </div>

      {/* Live Match Context Card — exact match & API score right inside Predict */}
      {match && displayScore ? (
        <div className="rounded-xl border border-kb-border bg-kb-surface p-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-kb-primary">
              <Radio className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {match.teams[0]} vs {match.teams[1]}
              </span>
            </span>
            <span className="shrink-0 rounded bg-kb-card px-1.5 py-0.5 text-[10px] font-bold text-kb-muted">
              Inn {match.innings}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <p className="text-sm font-extrabold text-kb-text">
              {battingTeam}:{' '}
              <span className="tabular-nums text-kb-primary">
                {displayScore.runs}/{displayScore.wickets}
              </span>{' '}
              <span className="text-xs font-semibold tabular-nums text-kb-muted">
                ({displayScore.overs} ov)
              </span>
            </p>
            <span className="text-xs font-bold tabular-nums text-kb-muted">
              RR {displayScore.runRate}
            </span>
          </div>
        </div>
      ) : null}

      {!user || !token ? (
        <AuthNotice
          action="predict overs"
          description="Pick 0–5, 6–10, or 11+ runs for the next over and climb the live leaderboard."
        />
      ) : (
        <div className="space-y-3">
          {loadError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          ) : null}

          {isLoading && openOvers.length === 0 ? (
            <div
              className="rounded-xl border border-kb-border bg-kb-card p-4"
              role="status"
              aria-label="Loading open overs"
            >
              <div className="h-5 w-40 animate-pulse rounded bg-kb-surface" />
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-16 animate-pulse rounded-lg bg-kb-surface/60" />
                ))}
              </div>
            </div>
          ) : openOvers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-kb-border bg-kb-card p-5 text-center">
              <Lock className="mx-auto h-5 w-5 text-kb-muted" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-kb-text">No over open right now</p>
              <p className="mt-1 text-xs text-kb-muted">
                Predictions reopen automatically before the next over begins.
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-xl border border-kb-border bg-kb-card p-4 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-kb-muted">
                    Open for Prediction
                  </p>
                  <span className="text-[10px] font-semibold text-kb-primary">
                    Locks on 1st ball
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {openOvers.map((o) => {
                    const key = overKey(o)
                    const selected = activeOver ? overKey(activeOver) === key : false
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSelectedOverKey(key)
                          setSubmitError(null)
                          setIsLockedError(false)
                          setLastSaved(null)
                        }}
                        aria-pressed={selected}
                        className={`min-h-[42px] rounded-xl border px-3.5 py-1.5 text-sm font-bold tabular-nums transition-colors ${
                          selected
                            ? 'border-kb-primary bg-kb-surface text-kb-primary'
                            : 'border-kb-border bg-kb-card text-kb-text hover:bg-kb-surface/60'
                        }`}
                      >
                        Inn {o.innings} · Over {o.over}
                      </button>
                    )
                  })}
                </div>
              </div>

              <fieldset>
                <legend className="text-xs font-bold uppercase tracking-wide text-kb-muted">
                  How many runs in Over {activeOver?.over}?
                </legend>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {BUCKET_OPTIONS.map((opt) => {
                    const isSelected = bucket === opt.value
                    return (
                      <label
                        key={opt.value}
                        className={`relative flex min-h-[68px] cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-kb-primary ${
                          isSelected
                            ? 'border-[#1677C8] bg-[#1677C8] text-white shadow-xs'
                            : 'border-kb-border bg-kb-card text-kb-text hover:bg-kb-surface/60'
                        }`}
                      >
                        <input
                          type="radio"
                          name="prediction-bucket"
                          value={opt.value}
                          checked={isSelected}
                          onChange={() => setBucket(opt.value)}
                          className="sr-only"
                        />
                        <span className="text-lg font-extrabold leading-tight tabular-nums">
                          {opt.label}
                        </span>
                        <span
                          className={`mt-0.5 text-[10px] font-semibold ${
                            isSelected ? 'text-sky-100' : 'text-kb-muted'
                          }`}
                        >
                          {opt.hint}
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>

              {submitError ? (
                <div
                  role="alert"
                  className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
                    isLockedError
                      ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                      : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
                  }`}
                >
                  {isLockedError ? (
                    <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{submitError}</span>
                </div>
              ) : null}

              {lastSaved ? (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-lg border border-kb-primary/40 bg-kb-surface p-3 text-sm font-medium text-kb-text"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-kb-primary" aria-hidden="true" />
                  <span>
                    Locked in: Inn {lastSaved.innings}, Over {lastSaved.over} →{' '}
                    <strong className="tabular-nums">{lastSaved.bucket}</strong> runs
                  </span>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting || !activeOver || Boolean(alreadyPredictedForActive)}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1677C8] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#125F9E] disabled:cursor-not-allowed disabled:bg-slate-400 dark:disabled:bg-slate-700"
              >
                <Target className="h-4 w-4" aria-hidden="true" />
                {submitting
                  ? 'Submitting…'
                  : alreadyPredictedForActive
                    ? `Predicted ${alreadyPredictedForActive.bucket} for Over ${activeOver?.over}`
                    : `Submit Prediction (${bucket})`}
              </button>
            </form>
          )}

          {predictions.length > 0 ? (
            <div className="rounded-xl border border-kb-border bg-kb-card p-3.5 shadow-xs">
              <h3 className="text-xs font-bold uppercase tracking-wide text-kb-muted">
                Your Picks (this session)
              </h3>
              <ul className="mt-2 divide-y divide-kb-border">
                {predictions.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="font-medium text-kb-text tabular-nums">
                      Inn {p.innings} · Over {p.over}
                    </span>
                    <span className="rounded-md bg-kb-surface px-2 py-0.5 text-xs font-bold text-kb-primary tabular-nums">
                      {p.bucket}
                    </span>
                    <span className="text-xs font-semibold text-kb-muted tabular-nums">
                      {p.points !== null ? `${p.points} pts` : 'Pending'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
    </section>
  )
}
