import { RankingsView } from '@/components/RankingsView'
import { SiteHeader } from '@/components/SiteHeader'

export default function RankingsPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <RankingsView />
    </div>
  )
}
