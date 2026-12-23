'use client'

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertCircle, MessageSquare, Send, ShieldAlert } from 'lucide-react'
import { ApiClientError, sendChat } from '@/lib/api'
import { formatTimeShort } from '@/lib/format'
import { AuthNotice } from './AuthNotice'
import type { ChatMessageDto, UserDto } from '@/lib/types'

interface ChatPanelProps {
  matchId: string
  messages: ChatMessageDto[]
  user: UserDto | null
  token: string | null
  onMessageSent: (msg: ChatMessageDto) => void
}

const MAX_LEN = 280
const QUICK_REACTIONS = [
  'What a shot!',
  'FOUR!',
  'SIX!',
  'Huge wicket!',
  'Tight over!',
]

function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] ?? '')
      .join('')
      .toUpperCase() || '?'
  )
}

export function ChatPanel({
  matchId,
  messages,
  user,
  token,
  onMessageSent,
}: ChatPanelProps) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorKind, setErrorKind] = useState<'moderation' | 'ratelimit' | 'general' | null>(null)
  const listRef = useRef<HTMLUListElement | null>(null)

  // Auto-scroll smoothly to the latest message
  useEffect(() => {
    const el = listRef.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [messages.length])

  const sendText = async (raw: string) => {
    if (!token) return
    const trimmed = raw.trim()
    if (!trimmed) {
      setError('Enter a message before sending.')
      setErrorKind('general')
      return
    }
    if (trimmed.length > MAX_LEN) {
      setError(`Message must be ${MAX_LEN} characters or fewer.`)
      setErrorKind('general')
      return
    }

    setSending(true)
    setError(null)
    setErrorKind(null)
    try {
      const res = await sendChat(matchId, { text: trimmed }, token)
      onMessageSent(res.message)
      setText('')
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 422) {
          setErrorKind('moderation')
          setError(
            err.message ||
              'Message blocked by moderation. Please keep chat respectful and try again.',
          )
        } else if (err.status === 429) {
          setErrorKind('ratelimit')
          setError(
            err.retryAfter !== null
              ? `Rate limit reached. Please wait ${err.retryAfter}s before sending another message.`
              : err.message || 'You are sending messages too fast. Please wait a few seconds.',
          )
        } else {
          setErrorKind('general')
          setError(err.message)
        }
      } else {
        setErrorKind('general')
        setError('Could not send message. Please try again.')
      }
    } finally {
      setSending(false)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void sendText(text)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (!sending) void sendText(text)
    }
  }

  return (
    <section id="panel-chat" aria-labelledby="chat-heading" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="chat-heading" className="text-sm font-bold uppercase tracking-wide text-kb-text">
            Live Fan Chat
          </h2>
          <span className="inline-flex items-center gap-1 rounded-full bg-kb-surface px-2 py-0.5 text-[10px] font-bold text-kb-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            {messages.length} msgs
          </span>
        </div>
        <span className="text-[10px] font-medium text-kb-muted">Moderated · 5/10s</span>
      </div>

      <div className="overflow-hidden rounded-xl border border-kb-border bg-kb-card shadow-xs">
        {messages.length === 0 ? (
          <div className="p-6 text-center">
            <MessageSquare className="mx-auto h-6 w-6 text-kb-primary/70" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-kb-text">No messages yet</p>
            <p className="mt-1 text-xs text-kb-muted">
              Start the conversation — live messages appear here instantly.
            </p>
          </div>
        ) : (
          <ul
            ref={listRef}
            className="max-h-[360px] space-y-2.5 overflow-y-auto scroll-smooth p-3.5"
            aria-label="Chat messages"
          >
            {messages.map((m) => {
              const isMe = user?.id === m.userId
              return (
                <li
                  key={m.id}
                  className={`flex items-start gap-2 ${isMe ? 'flex-row-reverse' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                      isMe
                        ? 'bg-[#1677C8] text-white'
                        : 'border border-kb-border bg-kb-surface text-kb-primary'
                    }`}
                  >
                    {initials(m.name)}
                  </span>
                  <div
                    className={`max-w-[82%] rounded-2xl border px-3 py-2 text-sm ${
                      isMe
                        ? 'rounded-tr-sm border-[#1677C8]/30 bg-kb-surface'
                        : 'rounded-tl-sm border-kb-border bg-kb-bg/70'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[11px] font-bold text-kb-text">
                        {m.name}
                        {isMe ? ' (You)' : ''}
                      </span>
                      <span className="shrink-0 text-[10px] text-kb-muted tabular-nums">
                        {formatTimeShort(m.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-snug text-kb-text/95">
                      {m.text}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {!user || !token ? (
        <AuthNotice
          action="join fan chat"
          description="Sign in to cheer, react to wickets, and chat live with other fans."
        />
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 rounded-xl border border-kb-border bg-kb-card p-3.5 shadow-xs"
        >
          {/* One-tap quick cheer chips */}
          <div
            className="no-scrollbar flex snap-x gap-1.5 overflow-x-auto pb-0.5 touch-pan-x"
            aria-label="Quick chat reactions"
          >
            {QUICK_REACTIONS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => void sendText(chip)}
                className="min-h-[32px] shrink-0 snap-start rounded-full border border-kb-border bg-kb-surface/60 px-2.5 text-[11px] font-semibold text-kb-text transition-colors hover:border-kb-primary hover:bg-kb-surface hover:text-kb-primary disabled:opacity-60"
              >
                {chip}
              </button>
            ))}
          </div>

          <label
            htmlFor="chat-input"
            className="block text-xs font-bold uppercase tracking-wide text-kb-muted"
          >
            Message
          </label>
          <textarea
            id="chat-input"
            rows={2}
            maxLength={MAX_LEN}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Share your take on the over… (Enter to send)"
            className="w-full resize-none rounded-lg border border-kb-border bg-kb-bg px-3 py-2 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
          />

          {error ? (
            <div
              role="alert"
              className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs font-medium ${
                errorKind === 'moderation'
                  ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                  : errorKind === 'ratelimit'
                    ? 'border-orange-300 bg-orange-50 text-orange-950 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200'
                    : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200'
              }`}
            >
              {errorKind === 'moderation' ? (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{error}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium tabular-nums text-kb-muted">
              {text.length}/{MAX_LEN}
            </span>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#1677C8] px-4 text-sm font-bold text-white hover:bg-[#125F9E] disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {sending ? 'Sending…' : 'Send'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
