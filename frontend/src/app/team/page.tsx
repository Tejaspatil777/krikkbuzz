'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { SiteHeader } from '@/components/SiteHeader'
import { TeamDetailView } from '@/components/TeamDetailView'

function TeamContent() {
  const searchParams = useSearchParams()
  return <TeamDetailView teamId={searchParams.get('id')} />
}

export default function TeamDetailPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-6 sm:px-4">
            <div className="h-32 animate-pulse rounded-2xl border border-kb-border bg-kb-surface/60" />
          </main>
        }
      >
        <TeamContent />
      </Suspense>
    </div>
  )
}
