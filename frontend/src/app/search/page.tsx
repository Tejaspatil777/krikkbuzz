'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { GlobalSearch } from '@/components/GlobalSearch'
import { SiteHeader } from '@/components/SiteHeader'

function SearchContent() {
  const searchParams = useSearchParams()
  const initialQuery = searchParams.get('q') ?? ''
  return (
    <main id="main-content" className="mx-auto w-full max-w-4xl flex-1 space-y-5 px-3 py-6 sm:px-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-kb-text">Global Search</h1>
        <p className="mt-1 text-sm text-kb-muted">
          Search across real Sportmonks matches, teams, and series.
        </p>
      </div>
      <GlobalSearch mode="page" initialQuery={initialQuery} />
    </main>
  )
}

export default function SearchPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-4xl flex-1 px-3 py-6 sm:px-4">
            <div className="h-12 animate-pulse rounded-lg bg-kb-surface" />
          </main>
        }
      >
        <SearchContent />
      </Suspense>
    </div>
  )
}
