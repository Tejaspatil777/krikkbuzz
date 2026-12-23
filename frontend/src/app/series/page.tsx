'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { SeriesView } from '@/components/SeriesView'
import { SiteHeader } from '@/components/SiteHeader'

function SeriesContent() {
  const searchParams = useSearchParams()
  return <SeriesView initialSeasonId={searchParams.get('seasonId')} />
}

export default function SeriesPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-6 sm:px-4">
            <div className="h-44 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60" />
          </main>
        }
      >
        <SeriesContent />
      </Suspense>
    </div>
  )
}
