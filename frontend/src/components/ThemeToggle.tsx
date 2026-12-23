'use client'

import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/lib/theme'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Light mode' : 'Dark mode'}
      data-testid="theme-toggle"
      className={`inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg border border-kb-border bg-kb-card text-kb-text transition-colors hover:bg-kb-surface ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-[#75BEFF]" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-[#1677C8]" aria-hidden="true" />
      )}
    </button>
  )
}
