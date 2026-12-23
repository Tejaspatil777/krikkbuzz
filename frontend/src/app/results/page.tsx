import { ResultsView } from '@/components/ResultsView'
import { SiteHeader } from '@/components/SiteHeader'

export default function ResultsPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <ResultsView />
    </div>
  )
}
