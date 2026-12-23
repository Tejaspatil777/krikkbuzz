import { PlayersView } from '@/components/PlayersView'
import { SiteHeader } from '@/components/SiteHeader'

export default function PlayersPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <PlayersView />
    </div>
  )
}
