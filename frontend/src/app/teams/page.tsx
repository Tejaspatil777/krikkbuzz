import { SiteHeader } from '@/components/SiteHeader'
import { TeamsView } from '@/components/TeamsView'

export default function TeamsPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <SiteHeader />
      <TeamsView />
    </div>
  )
}
