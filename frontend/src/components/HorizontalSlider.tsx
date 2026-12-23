'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

interface HorizontalSliderProps {
  children: ReactNode
  ariaLabel: string
  /** When true, stays a horizontal slider on desktop too; otherwise switches to a responsive grid on sm+. */
  alwaysSlider?: boolean
  itemClassName?: string
}

export function HorizontalSlider({
  children,
  ariaLabel,
  alwaysSlider = false,
}: HorizontalSliderProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(false)

  const updateButtons = useCallback(() => {
    const el = scrollerRef.current
    if (!el) return
    setCanPrev(el.scrollLeft > 4)
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  useEffect(() => {
    updateButtons()
    const el = scrollerRef.current
    if (!el) return
    el.addEventListener('scroll', updateButtons, { passive: true })
    window.addEventListener('resize', updateButtons)
    return () => {
      el.removeEventListener('scroll', updateButtons)
      window.removeEventListener('resize', updateButtons)
    }
  }, [updateButtons, children])

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current
    if (!el) return
    const delta = Math.max(240, Math.round(el.clientWidth * 0.82)) * direction
    el.scrollBy({ left: delta, behavior: 'smooth' })
  }

  return (
    <div className="relative">
      <div
        ref={scrollerRef}
        role="region"
        aria-label={ariaLabel}
        className={
          alwaysSlider
            ? 'no-scrollbar flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-smooth pb-1 touch-pan-x'
            : 'no-scrollbar flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-smooth pb-1 touch-pan-x sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3'
        }
      >
        {children}
      </div>

      {/* Working prev/next controls (shown whenever scrollable) */}
      {canPrev ? (
        <button
          type="button"
          onClick={() => scrollByAmount(-1)}
          aria-label={`Scroll ${ariaLabel} left`}
          className={`absolute top-1/2 left-1 z-10 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-kb-border bg-kb-card/95 text-kb-primary shadow-md backdrop-blur transition-colors hover:bg-kb-surface ${
            alwaysSlider ? '' : 'sm:hidden'
          }`}
        >
          <ChevronLeft className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : null}

      {canNext ? (
        <button
          type="button"
          onClick={() => scrollByAmount(1)}
          aria-label={`Scroll ${ariaLabel} right`}
          className={`absolute top-1/2 right-1 z-10 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-kb-border bg-kb-card/95 text-kb-primary shadow-md backdrop-blur transition-colors hover:bg-kb-surface ${
            alwaysSlider ? '' : 'sm:hidden'
          }`}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}
