import { createHash } from 'node:crypto'
import {
  type AskIntent,
  type BallFacts,
  containsAbuseBlocklist,
  validateCommentaryLine,
  validateIntentResult,
} from './guards'
import {
  buildCommentaryBatchPrompt,
  buildIntentPrompt,
  buildModerationPrompt,
} from './prompts'

export type CommentarySource = 'llm' | 'template'

export interface LlmAdapterConfig {
  geminiApiKey?: string
  groqApiKey?: string
  primaryModel?: string
  fallbackModel?: string
  timeoutMs?: number
  moderationTimeoutMs?: number
}

export function hashBallFacts(facts: BallFacts): string {
  return createHash('sha256')
    .update(
      JSON.stringify({
        over: facts.over,
        ball: facts.ball,
        batter: facts.batter,
        bowler: facts.bowler,
        runs: facts.runs,
        extras: facts.extras,
        extraType: facts.extraType ?? null,
        wicket: facts.wicket ?? null,
      }),
    )
    .digest('hex')
    .slice(0, 32)
}

export function templateCommentary(facts: BallFacts): string {
  const variant = (facts.over * 7 + facts.ball) % 4
  if (facts.wicket) {
    return [
      `Wicket! ${facts.batter} is out (${facts.wicket}) off ${facts.bowler}.`,
      `Breakthrough for ${facts.bowler}! ${facts.batter} departs (${facts.wicket}).`,
      `Big wicket! ${facts.bowler} gets ${facts.batter} (${facts.wicket}).`,
      `Out! ${facts.batter} dismissed (${facts.wicket}) by ${facts.bowler}.`,
    ][variant]!
  }
  if (facts.extraType === 'wide') {
    return `Wide from ${facts.bowler}, ${facts.extras} extra ${facts.extras === 1 ? 'run' : 'runs'} added.`
  }
  if (facts.extraType === 'no-ball') {
    return `No-ball by ${facts.bowler}, ${facts.runs} ${facts.runs === 1 ? 'run' : 'runs'} on the delivery.`
  }
  if (
    facts.extraType === 'bye' ||
    facts.extraType === 'leg-bye' ||
    facts.extraType === 'legbye'
  ) {
    return `${facts.extras} ${facts.extraType} off ${facts.bowler}, ${facts.batter} crosses over.`
  }
  if (facts.runs === 6) {
    return [
      `Six! ${facts.batter} launches ${facts.bowler} over the rope.`,
      `Maximum! Clean strike by ${facts.batter} off ${facts.bowler}.`,
      `Gone all the way! ${facts.batter} clears the fence against ${facts.bowler}.`,
      `Huge six! ${facts.batter} sends ${facts.bowler} into the stands.`,
    ][variant]!
  }
  if (facts.runs === 4) {
    return [
      `Four! ${facts.batter} drives ${facts.bowler} to the boundary.`,
      `Crisp shot! ${facts.batter} finds the gap off ${facts.bowler} for four.`,
      `Boundary! ${facts.batter} threads ${facts.bowler} past the infield.`,
      `Timed well! ${facts.batter} picks up four off ${facts.bowler}.`,
    ][variant]!
  }
  if (facts.runs === 0) {
    return [
      `Dot ball, tight line from ${facts.bowler} to ${facts.batter}.`,
      `Solid defence from ${facts.batter}, no run off ${facts.bowler}.`,
      `Good length from ${facts.bowler}, ${facts.batter} plays it back.`,
      `${facts.batter} leaves it alone, quiet ball from ${facts.bowler}.`,
    ][variant]!
  }
  const unit = facts.runs === 1 ? 'run' : 'runs'
  return [
    `${facts.batter} takes ${facts.runs} ${unit} off ${facts.bowler}.`,
    `Worked into space for ${facts.runs} ${unit} by ${facts.batter} off ${facts.bowler}.`,
    `Quick ${facts.runs} ${unit} for ${facts.batter} against ${facts.bowler}.`,
    `${facts.batter} nudges ${facts.bowler} away for ${facts.runs} ${unit}.`,
  ][variant]!
}

function extractJson(text: string): unknown {
  const withoutThink = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim()
  const cleaned = withoutThink.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim()
  return JSON.parse(cleaned)
}

/**
 * Gemini -> Groq -> deterministic template adapter with 60 s circuit breaker on HTTP 429.
 */
export function createLlmAdapter(config: LlmAdapterConfig = {}) {
  const geminiApiKey = config.geminiApiKey ?? process.env.GEMINI_API_KEY?.trim()
  const groqApiKey = config.groqApiKey ?? process.env.GROQ_API_KEY?.trim()
  const primaryModel = config.primaryModel ?? process.env.LLM_MODEL?.trim() ?? 'gemini-3.8-flash'
  const fallbackModel =
    config.fallbackModel ?? process.env.FALLBACK_MODEL?.trim() ?? 'openai/gpt-oss-20b'
  const timeoutMs = config.timeoutMs ?? 4000
  const moderationTimeoutMs = config.moderationTimeoutMs ?? 1500

  const breakerUntil = { gemini: 0, groq: 0 }

  async function callGemini(prompt: string, maxMs: number): Promise<string | null> {
    if (!geminiApiKey || Date.now() < breakerUntil.gemini) return null
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), maxMs)
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(primaryModel)}:generateContent?key=${encodeURIComponent(geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 400 },
          }),
        },
      )
      if (res.status === 429) {
        breakerUntil.gemini = Date.now() + 60_000
        return null
      }
      if (!res.ok) return null
      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      return data.candidates?.[0]?.content?.parts?.[0]?.text ?? null
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  }

  async function callGroq(prompt: string, maxMs: number): Promise<string | null> {
    if (!groqApiKey || Date.now() < breakerUntil.groq) return null
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), maxMs)
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${groqApiKey}`,
        },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: fallbackModel,
          temperature: 0.2,
          max_tokens: 400,
          messages: [{ role: 'user', content: prompt }],
        }),
      })
      if (res.status === 429) {
        breakerUntil.groq = Date.now() + 60_000
        return null
      }
      if (!res.ok) return null
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>
      }
      return data.choices?.[0]?.message?.content ?? null
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  }

  async function generateText(prompt: string, maxMs: number): Promise<string | null> {
    return (await callGemini(prompt, maxMs)) ?? (await callGroq(prompt, maxMs))
  }

  return {
    async generateCommentaryBatch(
      batch: BallFacts[],
      knownPlayers: string[],
    ): Promise<Array<{ text: string; source: CommentarySource }>> {
      const fallbacks = batch.map((b) => ({
        text: templateCommentary(b),
        source: 'template' as const,
      }))
      if (batch.length === 0 || (!geminiApiKey && !groqApiKey)) return fallbacks
      const raw = await generateText(buildCommentaryBatchPrompt(batch), timeoutMs)
      if (!raw) return fallbacks
      try {
        const parsed = extractJson(raw)
        if (!Array.isArray(parsed) || parsed.length !== batch.length) return fallbacks
        return batch.map((facts, idx) => {
          const line = parsed[idx]
          if (typeof line === 'string' && validateCommentaryLine(line, facts, knownPlayers)) {
            return { text: line.trim(), source: 'llm' as const }
          }
          return fallbacks[idx]!
        })
      } catch {
        return fallbacks
      }
    },

    async classifyIntent(
      question: string,
      knownPlayers: string[],
    ): Promise<{ intent: AskIntent; player: string | null } | null> {
      if (!geminiApiKey && !groqApiKey) return null
      const raw = await generateText(buildIntentPrompt(question, knownPlayers), timeoutMs)
      if (!raw) return null
      try {
        return validateIntentResult(extractJson(raw), knownPlayers)
      } catch {
        return null
      }
    },

    async moderateChat(text: string): Promise<{ blocked: boolean; source: 'llm' | 'blocklist' }> {
      if (containsAbuseBlocklist(text)) {
        return { blocked: true, source: 'blocklist' }
      }
      if (!geminiApiKey && !groqApiKey) {
        return { blocked: false, source: 'blocklist' }
      }
      const raw = await generateText(buildModerationPrompt(text), moderationTimeoutMs)
      if (!raw) {
        return { blocked: false, source: 'blocklist' }
      }
      try {
        const parsed = extractJson(raw) as { blocked?: unknown }
        if (typeof parsed?.blocked === 'boolean') {
          return { blocked: parsed.blocked, source: 'llm' }
        }
        return { blocked: false, source: 'blocklist' }
      } catch {
        return { blocked: false, source: 'blocklist' }
      }
    },
  }
}
