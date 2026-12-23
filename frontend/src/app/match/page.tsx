'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { MatchDetailView } from '@/components/MatchDetailView'
import { SiteHeader } from '@/components/SiteHeader'

function MatchPageContent() {
  const searchParams = useSearchParams()
  const id = searchParams.get('id')
  return <MatchDetailView matchId={id} />
}

export default function MatchDetailPage() {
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
        <MatchPageContent />
      </Suspense>
    </div>
  )
}
