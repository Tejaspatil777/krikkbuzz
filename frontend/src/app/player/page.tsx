'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { PlayerProfileView } from '@/components/PlayerProfileView'
import { SiteHeader } from '@/components/SiteHeader'

function PlayerContent() {
  const searchParams = useSearchParams()
  return <PlayerProfileView playerId={searchParams.get('id')} />
}

export default function PlayerDetailPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-5xl flex-1 px-3 py-6 sm:px-4">
            <div className="h-40 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60" />
          </main>
        }
      >
        <PlayerContent />
      </Suspense>
    </div>
  )
}
