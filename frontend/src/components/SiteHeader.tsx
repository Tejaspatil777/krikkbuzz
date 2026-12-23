'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { LogIn, LogOut, Menu, Search, X } from 'lucide-react'
import { useAuth } from '@/lib/auth'
import { GlobalSearch } from './GlobalSearch'
import { ThemeToggle } from './ThemeToggle'

export const PRIMARY_NAV = [
  { href: '/', label: 'Home' },
  { href: '/live', label: 'Live' },
  { href: '/results', label: 'Results' },
  { href: '/upcoming', label: 'Upcoming' },
  { href: '/series', label: 'Series' },
  { href: '/teams', label: 'Teams' },
  { href: '/players', label: 'Players' },
  { href: '/rankings', label: 'Rankings' },
] as const

function KrikbuzzLogo() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 sm:gap-2">
      <svg
        width="26"
        height="26"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0 sm:h-7 sm:w-7"
      >
        <rect width="32" height="32" rx="8" fill="#1677C8" />
        <circle cx="16" cy="16" r="8" stroke="#FFFFFF" strokeWidth="2" />
        <path d="M11 11C14 14 14 18 11 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
        <path d="M21 11C18 14 18 18 21 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <span className="truncate text-[15px] font-extrabold tracking-tight text-kb-text sm:text-base">
        Krikbuzz <span className="text-kb-primary">Live</span>
      </span>
    </span>
  )
}

export function SiteHeader() {
  const pathname = usePathname()
  const { user, clearSession } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname?.startsWith(`${href}/`)

  return (
    <header className="sticky top-0 z-40 border-b border-kb-border bg-kb-bg/95 backdrop-blur">
      {/* Main row */}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              setMenuOpen((v) => !v)
              setMobileSearchOpen(false)
            }}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg border border-kb-border bg-kb-card text-kb-text hover:bg-kb-surface lg:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>

          <Link href="/" className="min-w-0 rounded-md focus-visible:outline-2">
            <KrikbuzzLogo />
          </Link>
        </div>

        {/* Desktop navigation */}
        <nav aria-label="Main navigation" className="hidden items-center gap-0.5 lg:flex">
          {PRIMARY_NAV.map((item) => {
            const active = isActive(item.href)
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors xl:px-3 xl:text-sm ${
                  active
                    ? 'bg-kb-surface text-kb-primary'
                    : 'text-kb-muted hover:bg-kb-surface hover:text-kb-text'
                }`}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>

        {/* Right controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="hidden w-52 xl:block xl:w-64">
            <GlobalSearch mode="compact" />
          </div>

          <button
            type="button"
            onClick={() => {
              setMobileSearchOpen((v) => !v)
              setMenuOpen(false)
            }}
            aria-expanded={mobileSearchOpen}
            aria-label="Toggle search"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-kb-border bg-kb-card text-kb-text hover:bg-kb-surface xl:hidden"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          <ThemeToggle />

          {user ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden max-w-[100px] truncate text-xs font-semibold text-kb-text sm:inline">
                {user.name}
              </span>
              <button
                type="button"
                onClick={clearSession}
                aria-label="Sign out"
                title={`Sign out (${user.name})`}
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1 rounded-lg border border-kb-border bg-kb-card px-2 text-xs font-semibold text-kb-text hover:bg-kb-surface sm:px-2.5"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              aria-label="Sign in"
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#1677C8] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#125F9E] sm:px-3"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Sign in</span>
            </Link>
          )}
        </div>
      </div>

      {/* Mobile & tablet one-tap swipeable horizontal navigation bar */}
      <nav
        aria-label="Quick navigation"
        className="no-scrollbar flex snap-x gap-1.5 overflow-x-auto border-t border-kb-border bg-kb-bg px-3 py-1.5 touch-pan-x lg:hidden"
      >
        {PRIMARY_NAV.map((item) => {
          const active = isActive(item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex min-h-[34px] shrink-0 snap-start items-center rounded-full px-3 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#1677C8] text-white'
                  : 'border border-kb-border bg-kb-card text-kb-text hover:bg-kb-surface'
              }`}
            >
              {item.label}
            </Link>
          )
        })}
      </nav>

      {/* Expandable search bar */}
      {mobileSearchOpen ? (
        <div className="border-t border-kb-border bg-kb-bg px-3 py-2.5 sm:px-4 xl:hidden">
          <GlobalSearch mode="compact" onNavigate={() => setMobileSearchOpen(false)} />
        </div>
      ) : null}

      {/* Mobile navigation drawer */}
      {menuOpen ? (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-kb-border bg-kb-bg px-3 py-3 sm:px-4 lg:hidden"
        >
          <div className="grid grid-cols-2 gap-1.5">
            {PRIMARY_NAV.map((item) => {
              const active = isActive(item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold ${
                    active
                      ? 'bg-kb-surface text-kb-primary'
                      : 'text-kb-text hover:bg-kb-surface'
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </div>
        </nav>
      ) : null}
    </header>
  )
}
