import Link from 'next/link'
import { ArrowLeft, Radio } from 'lucide-react'
import { SiteHeader } from './SiteHeader'

export function SectionPlaceholder({
  title,
  phase,
  description,
}: {
  title: string
  phase: string
  description: string
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <main id="main-content" className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-12">
        <div className="w-full rounded-2xl border border-kb-border bg-kb-surface p-6 text-center sm:p-8">
          <span className="inline-block rounded-full bg-kb-card px-3 py-1 text-xs font-bold uppercase tracking-wide text-kb-primary">
            Scheduled for {phase}
          </span>
          <h1 className="mt-3 text-2xl font-extrabold text-kb-text">{title}</h1>
          <p className="mt-2 text-sm text-kb-muted">{description}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-kb-border bg-kb-card px-4 text-sm font-semibold text-kb-text hover:bg-kb-bg"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Home
            </Link>
            <Link
              href="/live"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1677C8] px-4 text-sm font-bold text-white hover:bg-[#125F9E]"
            >
              <Radio className="h-4 w-4" aria-hidden="true" />
              Open Live Hub
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
