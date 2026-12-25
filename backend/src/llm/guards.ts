import { z } from 'zod'

export const ASK_INTENTS = [
  'score',
  'top_scorer',
  'batter_runs',
  'bowler_wickets',
  'last_over',
  'run_rate',
  'required_rate',
  'boundaries',
  'last_wicket',
  'unsupported',
] as const

export type AskIntent = (typeof ASK_INTENTS)[number]

export interface BallFacts {
  batter: string
  bowler: string
  runs: number
  extras: number
  extraType?: string | null
  wicket?: string | null
  over: number
  ball: number
}

const intentResultSchema = z.object({
  intent: z.enum(ASK_INTENTS),
  player: z.string().nullable().default(null),
})

function buildPlayerTokenMap(knownPlayers: string[]): Set<string> {
  const tokens = new Set<string>()
  for (const name of knownPlayers) {
    const clean = name.trim()
    if (!clean) continue
    tokens.add(clean.toLowerCase())
    for (const part of clean.split(/[\s.-]+/).filter((p) => p.length >= 3)) {
      tokens.add(part.toLowerCase())
    }
  }
  return tokens
}

const COMMON_WORDS = new Set([
  'four', 'six', 'wide', 'ball', 'balls', 'over', 'overs', 'wicket', 'wickets',
  'out', 'caught', 'bowled', 'lbw', 'stumped', 'run', 'runs', 'bye', 'byes',
  'leg', 'dot', 'extra', 'extras', 'cover', 'mid', 'off', 'deep', 'fine',
  'square', 'straight', 'long', 'short', 'pitch', 'crease', 'stumps', 'bat',
  'batter', 'bowler', 'boundary', 'maximum', 'single', 'double', 'triple',
  'what', 'great', 'nice', 'huge', 'clean', 'crisp', 'sharp', 'tight', 'quiet',
  'smart', 'strong', 'big', 'good', 'well', 'that', 'this', 'the', 'and', 'for',
  'from', 'with', 'just', 'back', 'down', 'into', 'away', 'past', 'through',
  'across', 'goes', 'takes', 'plays', 'hits', 'sends', 'drives', 'pulls', 'cuts',
  'sweeps', 'flicks', 'defends', 'punches', 'edges', 'misses', 'appeals',
  'beats', 'scores', 'worked', 'nudges', 'solid', 'defence', 'no', 'yes', 'oh',
  'wow', 'metro', 'meteors', 'coastal', 'comets', 'inning', 'innings', 'delivery',
  'shot', 'stroke', 'yorker', 'bouncer', 'breakthrough', 'departs', 'dismissed',
  'gone', 'maximum', 'leaves', 'alone', 'quick',
])

export function validateCommentaryLine(
  line: string,
  facts: BallFacts,
  knownPlayers: string[],
): boolean {
  const trimmed = line.trim()
  if (!trimmed || trimmed.length > 220) return false

  const allowedNumbers = new Set([
    String(facts.runs),
    String(facts.extras),
    String(facts.over),
    String(facts.ball),
  ])
  for (const num of trimmed.match(/\d+/g) ?? []) {
    if (!allowedNumbers.has(num)) return false
  }

  const allowedPlayers = buildPlayerTokenMap([facts.batter, facts.bowler])
  for (const word of trimmed.match(/\b[A-Z][a-zA-Z]{2,}\b/g) ?? []) {
    const lower = word.toLowerCase()
    if (allowedPlayers.has(lower) || COMMON_WORDS.has(lower)) continue
    return false
  }

  return true
}

export function validateIntentResult(
  raw: unknown,
  knownPlayers: string[],
): { intent: AskIntent; player: string | null } {
  const parsed = intentResultSchema.safeParse(raw)
  if (!parsed.success || parsed.data.intent === 'unsupported') {
    return { intent: 'unsupported', player: null }
  }
  const { intent, player } = parsed.data
  if (player !== null) {
    const match = knownPlayers.find((p) => p.toLowerCase() === player.trim().toLowerCase())
    if (!match) return { intent: 'unsupported', player: null }
    return { intent, player: match }
  }
  return { intent, player: null }
}

const ABUSE_PATTERNS: RegExp[] = [
  /\b(?:kill yourself|kys|racial slur|rape threat|i will kill)\b/i,
  /\b(?:idiot|stupid|moron|bastard|bitch|fuck|fucking|shit|asshole|slut)\b/i,
  /\b(?:chutiya|madarchod|bhenchod|harami|kamina)\b/i,
]

export function containsAbuseBlocklist(text: string): boolean {
  return ABUSE_PATTERNS.some((pattern) => pattern.test(text))
}
