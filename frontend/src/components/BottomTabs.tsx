'use client'

import type { KeyboardEvent } from 'react'
import { MessageSquare, Radio, Sparkles, Target, Trophy } from 'lucide-react'

export type TabId = 'live' | 'predict' | 'table' | 'chat' | 'ask'

export interface TabDefinition {
  id: TabId
  label: string
  Icon: typeof Radio
}

export const ALL_TABS: TabDefinition[] = [
  { id: 'live', label: 'Live', Icon: Radio },
  { id: 'predict', label: 'Predict', Icon: Target },
  { id: 'table', label: 'Table', Icon: Trophy },
  { id: 'chat', label: 'Chat', Icon: MessageSquare },
  { id: 'ask', label: 'Ask', Icon: Sparkles },
]

export const SIDE_TABS: TabDefinition[] = ALL_TABS.filter((t) => t.id !== 'live')

interface TabBarProps {
  tabs: TabDefinition[]
  activeTab: TabId
  onChange: (tab: TabId) => void
  ariaLabel: string
  variant: 'bottom' | 'segmented'
  idPrefix: string
}

export function TabBar({
  tabs,
  activeTab,
  onChange,
  ariaLabel,
  variant,
  idPrefix,
}: TabBarProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx = -1
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') nextIdx = 0
    else if (e.key === 'End') nextIdx = tabs.length - 1
    if (nextIdx >= 0) {
      e.preventDefault()
      const nextTab = tabs[nextIdx]
      onChange(nextTab.id)
      const btn = document.getElementById(`${idPrefix}-tab-${nextTab.id}`)
      btn?.focus()
    }
  }

  if (variant === 'bottom') {
    return (
      <nav
        aria-label={ariaLabel}
        className="safe-pb fixed right-0 bottom-0 left-0 z-30 border-t border-kb-border bg-kb-card shadow-[0_-2px_10px_rgba(15,23,42,0.08)] md:hidden"
      >
        <div role="tablist" aria-label={ariaLabel} className="grid grid-cols-5">
          {tabs.map((tab, idx) => {
            const isActive = activeTab === tab.id
            const Icon = tab.Icon
            return (
              <button
                key={tab.id}
                id={`${idPrefix}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onChange(tab.id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                className={`relative flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                  isActive
                    ? 'text-kb-primary'
                    : 'text-kb-muted hover:bg-kb-surface/60 hover:text-kb-text'
                }`}
              >
                {isActive ? (
                  <span
                    className="absolute top-0 right-2 left-2 h-[3px] rounded-b bg-kb-primary"
                    aria-hidden="true"
                  />
                ) : null}
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </button>
            )
          })}
        </div>
      </nav>
    )
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="grid grid-cols-4 gap-1 rounded-2xl border border-kb-border bg-kb-card p-1 shadow-xs"
    >
      {tabs.map((tab, idx) => {
        const isActive = activeTab === tab.id
        const Icon = tab.Icon
        return (
          <button
            key={tab.id}
            id={`${idPrefix}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-controls={`panel-${tab.id}`}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-bold transition-all ${
              isActive
                ? 'bg-gradient-to-r from-[#0e5aa7] to-[#1677C8] text-white shadow-sm'
                : 'text-kb-muted hover:bg-kb-surface hover:text-kb-text'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{tab.label}</span>
          </button>
        )
      })}
    </div>
  )
}
