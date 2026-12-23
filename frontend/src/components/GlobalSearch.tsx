'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, Loader2, Search, Trophy, Users, X } from 'lucide-react'
import { ApiClientError, searchCricket } from '@/lib/api'
import { formatIstDate } from '@/lib/cricket-format'
import type { GlobalSearchResponse } from '@/lib/types'

interface GlobalSearchProps {
  mode: 'compact' | 'page'
  initialQuery?: string
  onNavigate?: () => void
}

const DEBOUNCE_MS = 280

export function GlobalSearch({
  mode,
  initialQuery = '',
  onNavigate,
}: GlobalSearchProps) {
  const router = useRouter()
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const [query, setQuery] = useState(initialQuery)
  const [open, setOpen] = useState(mode === 'page')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<GlobalSearchResponse | null>(null)

  useEffect(() => {
    setQuery(initialQuery)
  }, [initialQuery])

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResult(null)
      setError(null)
      setLoading(false)
      return
    }

    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await searchCricket(trimmed, controller.signal)
        setResult(res)
        if (mode === 'compact') setOpen(true)
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(err instanceof ApiClientError ? err.message : 'Search failed. Try again.')
      } finally {
        setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, mode])

  useEffect(() => {
    if (mode !== 'compact') return
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [mode])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = query.trim()
    if (!trimmed) return
    if (mode === 'compact') {
      setOpen(false)
      onNavigate?.()
    }
    router.push(`/search?q=${encodeURIComponent(trimmed)}`)
  }

  const totalCount = result
    ? result.matches.length + result.teams.length + result.series.length
    : 0

  const showResults =
    (mode === 'page' && query.trim().length >= 2) ||
    (mode === 'compact' && open && query.trim().length >= 2)

  const handleSelect = () => {
    if (mode === 'compact') setOpen(false)
    onNavigate?.()
  }

  const resultsBody = (
    <div className="space-y-3">
      {loading ? (
        <div className="flex items-center gap-2 p-3 text-xs text-kb-muted" role="status">
          <Loader2 className="h-4 w-4 animate-spin text-kb-primary" aria-hidden="true" />
          Searching real cricket data…
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      {!loading && !error && result && !result.configured ? (
        <p className="p-3 text-xs text-kb-muted">
          Sportmonks API is not configured on the server yet.
        </p>
      ) : null}

      {!loading && !error && result && result.configured && totalCount === 0 ? (
        <p className="p-3 text-xs text-kb-muted">
          No matches, teams, or series found for &ldquo;{result.query}&rdquo;.
        </p>
      ) : null}

      {!loading && !error && result && totalCount > 0 ? (
        <>
          {result.matches.length > 0 ? (
            <div>
              <h3 className="px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-kb-muted">
                Matches ({result.matches.length})
              </h3>
              <ul className="divide-y divide-kb-border rounded-lg border border-kb-border bg-kb-card">
                {result.matches.slice(0, mode === 'compact' ? 4 : 15).map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/match?id=${m.id}`}
                      onClick={handleSelect}
                      className="flex flex-col gap-0.5 px-3 py-2 text-sm transition-colors hover:bg-kb-surface"
                    >
                      <span className="font-semibold text-kb-text">
                        {m.localTeam.name} vs {m.visitorTeam.name}
                      </span>
                      <span className="text-xs text-kb-muted">
                        {m.league} · {formatIstDate(m.startingAt)} · {m.note || m.status}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.teams.length > 0 ? (
            <div>
              <h3 className="flex items-center gap-1 px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-kb-muted">
                <Users className="h-3 w-3" aria-hidden="true" />
                Teams ({result.teams.length})
              </h3>
              <ul className="divide-y divide-kb-border rounded-lg border border-kb-border bg-kb-card">
                {result.teams.slice(0, mode === 'compact' ? 4 : 15).map((t) => (
                  <li key={t.id}>
                    <Link
                      href={`/team?id=${t.id}`}
                      onClick={handleSelect}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm transition-colors hover:bg-kb-surface"
                    >
                      <span className="truncate font-semibold text-kb-text">{t.name}</span>
                      <span className="shrink-0 rounded bg-kb-surface px-1.5 py-0.5 text-[11px] font-bold text-kb-primary">
                        {t.code}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {result.series.length > 0 ? (
            <div>
              <h3 className="flex items-center gap-1 px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-kb-muted">
                <Trophy className="h-3 w-3" aria-hidden="true" />
                Series ({result.series.length})
              </h3>
              <ul className="divide-y divide-kb-border rounded-lg border border-kb-border bg-kb-card">
                {result.series.slice(0, mode === 'compact' ? 3 : 10).map((s) => (
                  <li key={s.id}>
                    <Link
                      href={s.seasonId ? `/series?seasonId=${s.seasonId}` : '/series'}
                      onClick={handleSelect}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-sm transition-colors hover:bg-kb-surface"
                    >
                      <span className="truncate font-semibold text-kb-text">{s.name}</span>
                      {s.code ? (
                        <span className="shrink-0 text-xs font-medium text-kb-muted">{s.code}</span>
                      ) : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {mode === 'compact' ? (
            <Link
              href={`/search?q=${encodeURIComponent(query.trim())}`}
              onClick={handleSelect}
              className="block rounded-lg bg-kb-surface px-3 py-2 text-center text-xs font-semibold text-kb-primary hover:opacity-90"
            >
              View all results for &ldquo;{query.trim()}&rdquo;
            </Link>
          ) : null}
        </>
      ) : null}
    </div>
  )

  return (
    <div ref={wrapperRef} className={mode === 'compact' ? 'relative w-full' : 'w-full space-y-4'}>
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Global cricket search"
        className="relative"
      >
        <label htmlFor={mode === 'compact' ? 'header-search-input' : 'page-search-input'} className="sr-only">
          Search teams, matches, or series
        </label>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-kb-muted"
          aria-hidden="true"
        />
        <input
          id={mode === 'compact' ? 'header-search-input' : 'page-search-input'}
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            if (mode === 'compact') setOpen(true)
          }}
          onFocus={() => {
            if (mode === 'compact' && query.trim().length >= 2) setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && mode === 'compact') {
              setOpen(false)
            }
          }}
          placeholder="Search teams, matches, series…"
          className={`w-full rounded-lg border border-kb-border bg-kb-card pr-9 pl-9 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none ${
            mode === 'compact' ? 'min-h-[38px] py-1.5' : 'min-h-[46px] py-2.5'
          }`}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setResult(null)
              setError(null)
            }}
            aria-label="Clear search"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-kb-muted hover:text-kb-text"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </form>

      {mode === 'page' && query.trim().length < 2 ? (
        <div className="rounded-xl border border-dashed border-kb-border bg-kb-surface/50 p-6 text-center">
          <Search className="mx-auto h-6 w-6 text-kb-primary" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-kb-text">
            Search real matches, teams, and series
          </p>
          <p className="mt-1 text-xs text-kb-muted">
            Type at least 2 characters (for example: &ldquo;India&rdquo;, &ldquo;Sri Lanka&rdquo;, or &ldquo;BBL&rdquo;). Player search requires a dedicated player index endpoint not yet exposed by the current backend layer.
          </p>
        </div>
      ) : null}

      {showResults ? (
        mode === 'compact' ? (
          <div className="absolute right-0 left-0 z-50 mt-1.5 max-h-[70vh] overflow-y-auto rounded-xl border border-kb-border bg-kb-bg p-2.5 shadow-lg">
            {resultsBody}
          </div>
        ) : (
          <div>{resultsBody}</div>
        )
      ) : null}
    </div>
  )
}
