import type {
  ExternalMatchDto,
  ExternalMatchScoreDto,
  ExtraType,
  LiveExternalMatchesResponse,
} from '../contract'

const BASE_URL = 'https://cricket.sportmonks.com/api/v2.0'
const CACHE_TTL_MS = 30_000
const REQUEST_TIMEOUT_MS = 10_000
const MAX_MATCHES = 12

interface RawTeam {
  id?: number
  name?: string
  code?: string
  image_path?: string | null
}

interface RawRun {
  team_id?: number
  inning?: number
  score?: number
  wickets?: number
  overs?: number
}

interface RawPlayer {
  fullname?: string
  firstname?: string
  lastname?: string
}

interface RawBallScore {
  name?: string
  runs?: number
  four?: boolean
  six?: boolean
  bye?: number
  leg_bye?: number
  noball?: number
  noball_runs?: number
  is_wicket?: boolean
  ball?: boolean
  out?: boolean
}

export interface RawSportmonksBall {
  id?: number
  team_id?: number
  ball?: number
  scoreboard?: string
  batsman?: RawPlayer | null
  bowler?: RawPlayer | null
  score?: RawBallScore | null
  team?: RawTeam | null
  updated_at?: string
}

export interface RawSportmonksFixture {
  id?: number
  type?: string
  round?: string | null
  status?: string
  note?: string | null
  live?: boolean
  starting_at?: string | null
  league?: { name?: string } | null
  venue?: { name?: string; city?: string } | null
  localteam?: RawTeam | null
  visitorteam?: RawTeam | null
  runs?: RawRun[] | null
  balls?: RawSportmonksBall[] | null
}

export interface RealDelivery {
  innings: 1 | 2
  over: number
  ball: number
  legal: boolean
  batter: string
  bowler: string
  runs: number
  extras: number
  extraType: ExtraType
  wicket: string | null
  commentary: string
}

export interface RealMatchFeed {
  fixtureId: number
  teams: [string, string]
  league: string
  status: string
  note: string | null
  isLive: boolean
  startingAt: string | null
  deliveries: RealDelivery[]
}

const INDIA_PATTERN = /\b(india|indian|ind|ipl|bcci|ranji|syed mushtaq|vijay hazare|duleep|wpl|csk|mi|rcb|kkr|srh|rr|dc|pbks|lsg|gt)\b/i
const NOT_IN_PLAY_STATUS = /^(ns|finished|aban\.?|cancl\.?|postp\.?|tba|cancelled|abandoned|postponed)$/i

function isTrulyInPlay(status: string, liveFlag?: boolean): boolean {
  if (!status) return Boolean(liveFlag)
  if (NOT_IN_PLAY_STATUS.test(status.trim())) return false
  return Boolean(liveFlag) || /inning|live|break|lunch|tea|stumps|int\./i.test(status)
}

function playerName(p?: RawPlayer | null, fallback = 'Unknown'): string {
  const full = p?.fullname?.trim()
  if (full) return full
  const joined = [p?.firstname?.trim(), p?.lastname?.trim()].filter(Boolean).join(' ')
  return joined || fallback
}

export function mapSportmonksBall(raw: RawSportmonksBall): RealDelivery | null {
  if (typeof raw.ball !== 'number') return null
  const scoreName = raw.score?.name?.trim() || ''
  const lowerName = scoreName.toLowerCase()
  const innings: 1 | 2 = raw.scoreboard === 'S2' ? 2 : 1

  const wholeOver = Math.floor(raw.ball)
  const over = wholeOver + 1
  const ballInOver = Math.max(1, Math.round((raw.ball - wholeOver) * 10))
  const legal = raw.score?.ball !== false

  const batter = playerName(raw.batsman, 'Batter')
  const bowler = playerName(raw.bowler, 'Bowler')
  const rawRuns = Number(raw.score?.runs ?? 0)
  const bye = Number(raw.score?.bye ?? 0)
  const legBye = Number(raw.score?.leg_bye ?? 0)
  const noBallFlag = Number(raw.score?.noball ?? 0)
  const noBallRuns = Number(raw.score?.noball_runs ?? 0)
  const isWicket = Boolean(raw.score?.is_wicket || raw.score?.out)

  let runs = rawRuns
  let extras = 0
  let extraType: ExtraType = null
  let wicket: string | null = null

  if (lowerName.includes('wide')) {
    extraType = 'wide'
    extras = Math.max(1, rawRuns)
    runs = 0
  } else if (noBallFlag > 0 || noBallRuns > 0 || lowerName.includes('no ball')) {
    extraType = 'noball'
    extras = Math.max(1, noBallRuns || noBallFlag || 1)
    runs = Math.max(0, rawRuns - extras)
  } else if (bye > 0 || lowerName.includes('bye') && !lowerName.includes('leg')) {
    extraType = 'bye'
    extras = Math.max(1, bye || rawRuns)
    runs = 0
  } else if (legBye > 0 || lowerName.includes('leg bye')) {
    extraType = 'legbye'
    extras = Math.max(1, legBye || rawRuns)
    runs = 0
  } else if (isWicket) {
    wicket = scoreName || 'out'
    runs = Math.max(0, rawRuns)
  }

  let commentary: string
  if (wicket) {
    commentary = `${bowler} to ${batter} — WICKET! ${wicket}.`
  } else if (extraType === null && runs === 6) {
    commentary = `${bowler} to ${batter} — SIX!`
  } else if (extraType === null && runs === 4) {
    commentary = `${bowler} to ${batter} — FOUR!`
  } else if (scoreName) {
    commentary = `${bowler} to ${batter} — ${scoreName}.`
  } else {
    const total = runs + extras
    commentary = `${bowler} to ${batter} — ${total === 0 ? 'No run' : `${total} run${total === 1 ? '' : 's'}`}.`
  }

  return {
    innings,
    over,
    ball: ballInOver,
    legal,
    batter,
    bowler,
    runs,
    extras,
    extraType,
    wicket,
    commentary,
  }
}

export function buildRealMatchFeed(raw: RawSportmonksFixture): RealMatchFeed | null {
  if (typeof raw.id !== 'number' || !Array.isArray(raw.balls) || raw.balls.length === 0) {
    return null
  }

  const deliveries = [...raw.balls]
    .sort((a, b) => {
      const ia = a.scoreboard === 'S2' ? 2 : 1
      const ib = b.scoreboard === 'S2' ? 2 : 1
      if (ia !== ib) return ia - ib
      const ba = Number(a.ball ?? 0)
      const bb = Number(b.ball ?? 0)
      if (ba !== bb) return ba - bb
      return Number(a.id ?? 0) - Number(b.id ?? 0)
    })
    .map(mapSportmonksBall)
    .filter((d): d is RealDelivery => d !== null)

  if (deliveries.length === 0) return null

  const localName = raw.localteam?.name?.trim() || 'Team A'
  const visitorName = raw.visitorteam?.name?.trim() || 'Team B'
  const firstBallTeamId = raw.balls.find((b) => b.scoreboard !== 'S2')?.team_id
  let teams: [string, string] = [localName, visitorName]
  if (firstBallTeamId && raw.visitorteam?.id && firstBallTeamId === raw.visitorteam.id) {
    teams = [visitorName, localName]
  }

  const status = raw.status?.trim() || 'Scheduled'
  return {
    fixtureId: raw.id,
    teams,
    league: raw.league?.name?.trim() || 'Cricket',
    status,
    note: raw.note?.trim() || null,
    isLive: isTrulyInPlay(status, raw.live),
    startingAt: raw.starting_at ?? null,
    deliveries,
  }
}

export function mapSportmonksFixture(raw: RawSportmonksFixture): ExternalMatchDto | null {
  if (typeof raw.id !== 'number') return null

  const localTeam = {
    id: raw.localteam?.id ?? 0,
    name: raw.localteam?.name?.trim() || 'TBA',
    code: raw.localteam?.code?.trim() || 'T1',
    imagePath: raw.localteam?.image_path ?? null,
  }
  const visitorTeam = {
    id: raw.visitorteam?.id ?? 0,
    name: raw.visitorteam?.name?.trim() || 'TBA',
    code: raw.visitorteam?.code?.trim() || 'T2',
    imagePath: raw.visitorteam?.image_path ?? null,
  }

  const teamNameById = new Map<number, string>([
    [localTeam.id, localTeam.code || localTeam.name],
    [visitorTeam.id, visitorTeam.code || visitorTeam.name],
  ])

  const scores: ExternalMatchScoreDto[] = Array.isArray(raw.runs)
    ? raw.runs
        .map((r) => ({
          teamId: typeof r.team_id === 'number' ? r.team_id : null,
          teamName:
            (typeof r.team_id === 'number' ? teamNameById.get(r.team_id) : undefined) ?? 'Team',
          inning: Number(r.inning ?? 1),
          score: Number(r.score ?? 0),
          wickets: Number(r.wickets ?? 0),
          overs: Number(r.overs ?? 0),
        }))
        .sort((a, b) => a.inning - b.inning)
    : []

  const league = raw.league?.name?.trim() || 'Cricket'
  const venueParts = [raw.venue?.name?.trim(), raw.venue?.city?.trim()].filter(Boolean)
  const venue = venueParts.length > 0 ? venueParts.join(', ') : null
  const status = raw.status?.trim() || 'Scheduled'

  const searchText = `${league} ${localTeam.name} ${localTeam.code} ${visitorTeam.name} ${visitorTeam.code} ${raw.round ?? ''}`
  const isIndiaRelated = INDIA_PATTERN.test(searchText)

  return {
    id: raw.id,
    league,
    type: raw.type?.trim() || 'Match',
    round: raw.round?.trim() || null,
    status,
    note: raw.note?.trim() || null,
    live: isTrulyInPlay(status, raw.live),
    venue,
    startingAt: raw.starting_at ?? null,
    localTeam,
    visitorTeam,
    scores,
    isIndiaRelated,
  }
}

export function sortExternalMatches(matches: ExternalMatchDto[]): ExternalMatchDto[] {
  return [...matches].sort((a, b) => {
    if (a.live !== b.live) return a.live ? -1 : 1
    if (a.isIndiaRelated !== b.isIndiaRelated) return a.isIndiaRelated ? -1 : 1
    return 0
  })
}

export function createSportmonksService(
  options: {
    getApiKey?: () => string | undefined
    fetchFn?: typeof fetch
    nowFn?: () => number
    cacheTtlMs?: number
  } = {},
) {
  const getApiKey = options.getApiKey ?? (() => process.env.SPORTMONKS_API_KEY)
  const fetchFn = options.fetchFn ?? fetch
  const nowFn = options.nowFn ?? Date.now
  const cacheTtlMs = options.cacheTtlMs ?? CACHE_TTL_MS

  let cached: { value: LiveExternalMatchesResponse; expiresAt: number } | null = null

  async function requestFixtures(
    path: '/livescores' | '/fixtures',
    apiKey: string,
    include = 'localteam,visitorteam,runs,league,venue',
    extraParams = '',
  ): Promise<RawSportmonksFixture[]> {
    const url = `${BASE_URL}${path}?api_token=${encodeURIComponent(apiKey)}&include=${include}${extraParams}`
    const res = await fetchFn(url, {
      method: 'GET',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error('Sportmonks API key was rejected. Check SPORTMONKS_API_KEY in backend/.env.')
      }
      if (res.status === 429) {
        throw new Error('Sportmonks rate limit reached. Showing cached data when available.')
      }
      throw new Error(`Sportmonks returned HTTP ${res.status}.`)
    }

    const body = (await res.json()) as { data?: unknown }
    return Array.isArray(body.data) ? (body.data as RawSportmonksFixture[]) : []
  }

  return {
    async getLiveMatches(): Promise<LiveExternalMatchesResponse> {
      const apiKey = getApiKey()?.trim()
      const now = nowFn()
      if (!apiKey) {
        return {
          configured: false,
          source: 'none',
          updatedAt: new Date(now).toISOString(),
          matches: [],
        }
      }

      if (cached && now < cached.expiresAt) {
        return cached.value
      }

      try {
        let source: 'livescores' | 'fixtures' = 'livescores'
        let rawList = await requestFixtures('/livescores', apiKey)

        if (rawList.length === 0) {
          source = 'fixtures'
          rawList = await requestFixtures(
            '/fixtures',
            apiKey,
            'localteam,visitorteam,runs,league,venue',
            '&sort=-starting_at',
          )
        }

        const mapped = sortExternalMatches(
          rawList
            .map(mapSportmonksFixture)
            .filter((item): item is ExternalMatchDto => item !== null),
        ).slice(0, MAX_MATCHES)

        const value: LiveExternalMatchesResponse = {
          configured: true,
          source,
          updatedAt: new Date(now).toISOString(),
          matches: mapped,
        }
        cached = { value, expiresAt: now + cacheTtlMs }
        return value
      } catch (err) {
        const rawMessage = err instanceof Error ? err.message : 'Unable to fetch Sportmonks scores.'
        const safeMessage = rawMessage.replaceAll(apiKey, '[REDACTED]')
        const value: LiveExternalMatchesResponse = {
          configured: true,
          source: 'none',
          updatedAt: new Date(now).toISOString(),
          matches: cached?.value.matches ?? [],
          error: safeMessage,
        }
        cached = { value, expiresAt: now + Math.min(10_000, cacheTtlMs) }
        return value
      }
    },

    /**
     * Loads the best real Sportmonks match with ball-by-ball data:
     * 1. Any currently in-play India match (or any in-play match) from /livescores
     * 2. Unless liveOnly=true, falls back to the most recent match with ball-by-ball data
     */
    async getRealMatchFeed(opts?: { liveOnly?: boolean }): Promise<RealMatchFeed | null> {
      const apiKey = getApiKey()?.trim()
      if (!apiKey) return null

      try {
        const lightInclude = 'localteam,visitorteam,runs,league,venue'
        const fullInclude = 'localteam,visitorteam,runs,league,venue,balls'

        // 1. Check /livescores first (lightweight, fast)
        const liveRaw = await requestFixtures('/livescores', apiKey, lightInclude)
        const liveCandidates = liveRaw
          .map(mapSportmonksFixture)
          .filter((m): m is ExternalMatchDto => m !== null && m.live)
        const sortedLive = sortExternalMatches(liveCandidates)

        if (sortedLive.length > 0) {
          const singleUrl = `${BASE_URL}/fixtures/${sortedLive[0].id}?api_token=${encodeURIComponent(apiKey)}&include=${fullInclude}`
          const singleRes = await fetchFn(singleUrl, {
            method: 'GET',
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          })
          if (singleRes.ok) {
            const body = (await singleRes.json()) as { data?: RawSportmonksFixture }
            const feed = body.data ? buildRealMatchFeed(body.data) : null
            if (feed) return feed
          }
        }

        if (opts?.liveOnly) {
          return null
        }

        // 2. Otherwise pick the latest India (or international) finished fixture with runs (lightweight!)
        const fxRaw = await requestFixtures('/fixtures', apiKey, lightInclude, '&sort=-starting_at')
        const fxMapped = fxRaw
          .map(mapSportmonksFixture)
          .filter((m): m is ExternalMatchDto => m !== null && m.scores.length > 0)

        const candidates = [
          ...fxMapped.filter((m) => m.isIndiaRelated),
          ...fxMapped.filter((m) => !m.isIndiaRelated),
        ].slice(0, 5)

        for (const candidate of candidates) {
          const singleUrl = `${BASE_URL}/fixtures/${candidate.id}?api_token=${encodeURIComponent(apiKey)}&include=${fullInclude}`
          const singleRes = await fetchFn(singleUrl, {
            method: 'GET',
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          })
          if (!singleRes.ok) continue
          const body = (await singleRes.json()) as { data?: RawSportmonksFixture }
          const feed = body.data ? buildRealMatchFeed(body.data) : null
          if (feed) return feed
        }

        return null
      } catch {
        return null
      }
    },

    clearCache() {
      cached = null
    },
  }
}
