import { SiteHeader } from '@/components/SiteHeader'
import { UpcomingView } from '@/components/UpcomingView'

export default function UpcomingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <UpcomingView />
    </div>
  )
}
