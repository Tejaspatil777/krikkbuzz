'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, Loader2, Mic, Sparkles } from 'lucide-react'
import { ApiClientError, askMatch } from '@/lib/api'
import { AuthNotice } from './AuthNotice'
import type { UserDto } from '@/lib/types'

interface AskPanelProps {
  matchId: string
  user: UserDto | null
  token: string | null
}

interface AskEntry {
  id: number
  question: string
  answer: string
}

const SUGGESTIONS = [
  'What is the current score?',
  'Who is the top scorer?',
  'What is the run rate?',
  'How did the last over go?',
]

export function AskPanel({ matchId, user, token }: AskPanelProps) {
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<AskEntry[]>([])
  const [voiceSupported, setVoiceSupported] = useState(false)
  const [listening, setListening] = useState(false)

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string
        interimResults: boolean
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
        onerror: (() => void) | null
        onend: (() => void) | null
        start: () => void
      }
      webkitSpeechRecognition?: new () => {
        lang: string
        interimResults: boolean
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
        onerror: (() => void) | null
        onend: (() => void) | null
        start: () => void
      }
    }
    setVoiceSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition))
  }, [])

  const startVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string
        interimResults: boolean
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
        onerror: (() => void) | null
        onend: (() => void) | null
        start: () => void
      }
      webkitSpeechRecognition?: new () => {
        lang: string
        interimResults: boolean
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
        onerror: (() => void) | null
        onend: (() => void) | null
        start: () => void
      }
    }
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition
    if (!Ctor) return
    const rec = new Ctor()
    rec.lang = 'en-IN'
    rec.interimResults = false
    setListening(true)
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? ''
      if (transcript) {
        setQuestion(transcript)
        void submitQuestion(transcript)
      }
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    rec.start()
  }

  const submitQuestion = async (rawQuestion: string) => {
    if (!token) return
    const trimmed = rawQuestion.trim()
    if (!trimmed) {
      setError('Enter a question about the match.')
      return
    }

    setAsking(true)
    setError(null)
    try {
      const res = await askMatch(matchId, { question: trimmed }, token)
      setHistory((prev) => [
        { id: Date.now(), question: trimmed, answer: res.answer },
        ...prev,
      ])
      setQuestion('')
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message)
      } else {
        setError('Could not get an answer right now. Please try again.')
      }
    } finally {
      setAsking(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submitQuestion(question)
  }

  return (
    <section id="panel-ask" aria-labelledby="ask-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="ask-heading" className="text-sm font-bold uppercase tracking-wide text-kb-text">
          Ask the Match
        </h2>
        <span className="text-[11px] font-medium text-kb-muted">Grounded stats only</span>
      </div>

      {!user || !token ? (
        <AuthNotice
          action="ask match questions"
          description="Get grounded answers computed directly from the live match database."
        />
      ) : (
        <div className="space-y-3">
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-xl border border-kb-border bg-kb-card p-4 shadow-xs"
          >
            <div>
              <label
                htmlFor="ask-input"
                className="block text-xs font-bold uppercase tracking-wide text-kb-muted"
              >
                Your Question
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  id="ask-input"
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g. Who is the top scorer?"
                  className="min-h-[44px] flex-1 rounded-lg border border-kb-border bg-kb-bg px-3 py-2 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
                />
                {voiceSupported ? (
                  <button
                    type="button"
                    disabled={asking || listening}
                    onClick={startVoice}
                    aria-label="Ask using voice"
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border px-2.5 ${
                      listening
                        ? 'border-red-400 bg-red-50 text-red-700'
                        : 'border-kb-border bg-kb-surface text-kb-text hover:bg-kb-bg'
                    }`}
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5" aria-label="Suggested questions">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={asking}
                  onClick={() => {
                    setQuestion(s)
                    void submitQuestion(s)
                  }}
                  className="min-h-[34px] rounded-full border border-kb-border bg-kb-surface/60 px-2.5 py-1 text-xs font-medium text-kb-text hover:border-kb-primary hover:bg-kb-surface hover:text-kb-primary disabled:opacity-60"
                >
                  {s}
                </button>
              ))}
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            <button
              type="submit"
              disabled={asking}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#1677C8] px-4 text-sm font-bold text-white hover:bg-[#125F9E] disabled:opacity-60"
            >
              {asking ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Checking match data…
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Ask Match
                </>
              )}
            </button>
          </form>

          {history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-kb-border bg-kb-card p-5 text-center">
              <Sparkles className="mx-auto h-5 w-5 text-kb-muted" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-kb-text">
                Ask anything about this match
              </p>
              <p className="mt-1 text-xs text-kb-muted">
                Answers come from stored deliveries. Questions outside this match are refused.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5" aria-label="Ask history">
              {history.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-kb-border bg-kb-card p-3.5 shadow-xs"
                >
                  <p className="text-xs font-bold text-kb-muted">{item.question}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-kb-text">{item.answer}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
