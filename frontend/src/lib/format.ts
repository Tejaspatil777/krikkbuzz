import type { BallDto } from './types'

export interface BallBadge {
  label: string
  srLabel: string
  className: string
}

/**
 * Returns text + accessible high-contrast styling for a delivery.
 * Never relies on colour alone (FR-UI-5).
 */
export function getBallBadge(ball: BallDto): BallBadge {
  if (ball.wicket) {
    return {
      label: 'W',
      srLabel: `Wicket: ${ball.wicket}`,
      className: 'bg-red-700 text-white border-red-800',
    }
  }

  if (ball.extraType === 'wide') {
    return {
      label: ball.extras > 1 ? `WD+${ball.extras}` : 'WD',
      srLabel: `Wide, ${ball.extras} extra runs`,
      className: 'bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
    }
  }

  if (ball.extraType === 'noball') {
    return {
      label: 'NB',
      srLabel: `No ball, ${ball.extras} extras`,
      className: 'bg-amber-100 text-amber-900 border-amber-400 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700',
    }
  }

  if (ball.extraType === 'bye') {
    return {
      label: `B${ball.extras}`,
      srLabel: `${ball.extras} bye runs`,
      className: 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-700',
    }
  }

  if (ball.extraType === 'legbye') {
    return {
      label: `LB${ball.extras}`,
      srLabel: `${ball.extras} leg bye runs`,
      className: 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-700',
    }
  }

  if (ball.runs === 6) {
    return {
      label: '6',
      srLabel: 'Six runs',
      className: 'bg-[#1677C8] text-white border-[#125F9E]',
    }
  }

  if (ball.runs === 4) {
    return {
      label: '4',
      srLabel: 'Four runs',
      className: 'bg-sky-100 text-[#125F9E] border-sky-400 dark:bg-sky-950/60 dark:text-sky-200 dark:border-sky-700',
    }
  }

  if (ball.runs === 0) {
    return {
      label: '•',
      srLabel: 'Dot ball',
      className: 'bg-slate-100 text-slate-600 border-slate-300 dark:bg-kb-surface dark:text-kb-muted dark:border-kb-border',
    }
  }

  return {
    label: String(ball.runs),
    srLabel: `${ball.runs} run${ball.runs === 1 ? '' : 's'}`,
    className: 'bg-slate-200 text-slate-900 border-slate-300 dark:bg-kb-surface dark:text-kb-text dark:border-kb-border',
  }
}

export function formatTimeShort(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}
