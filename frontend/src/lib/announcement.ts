import type { BallDto } from './types'

/**
 * Generates a polite ARIA live announcement ONLY for high-signal events:
 * wickets, boundaries (4 or 6), and end-of-over summaries.
 * Dot balls, singles, doubles, triples, and extras return null.
 * Uses server-provided `score` verbatim; never calculates scores.
 */
export function formatBallAnnouncement(ball: BallDto): string | null {
  if (ball.wicket) {
    return `Wicket! ${ball.batter} out off ${ball.bowler}. Score ${ball.score.runs} for ${ball.score.wickets} after ${ball.score.overs} overs.`
  }

  if (ball.extraType === null && ball.runs === 6) {
    return `Six! ${ball.batter} hits ${ball.bowler} for six. Score ${ball.score.runs} for ${ball.score.wickets}.`
  }

  if (ball.extraType === null && ball.runs === 4) {
    return `Four! ${ball.batter} hits ${ball.bowler} for four. Score ${ball.score.runs} for ${ball.score.wickets}.`
  }

  if (ball.legal && ball.ball === 6) {
    return `End of over ${ball.over}. Score ${ball.score.runs} for ${ball.score.wickets}, run rate ${ball.score.runRate}.`
  }

  return null
}
