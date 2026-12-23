import Link from 'next/link'
import { LogIn } from 'lucide-react'

export function AuthNotice({
  action,
  description,
}: {
  action: string
  description: string
}) {
  return (
    <div className="rounded-xl border border-kb-border bg-kb-card p-5 text-center shadow-xs">
      <p className="text-sm font-semibold text-kb-text">Sign in to {action}</p>
      <p className="mt-1 text-sm text-kb-muted">{description}</p>
      <Link
        href="/auth"
        className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1677C8] px-4 py-2 text-sm font-semibold text-white hover:bg-[#125F9E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kb-primary"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        Continue with Google
      </Link>
    </div>
  )
}
