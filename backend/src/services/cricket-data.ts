import type {
  BattingEntryDto,
  BowlingEntryDto,
  CommentaryBallDto,
  GlobalSearchResponse,
  LeagueDto,
  LineupPlayerDto,
  PlayerCareerStatDto,
  PlayerProfileDto,
  PlayerRankingEntryDto,
  PlayerRankingsResponse,
  RankingGroupDto,
  RealFixtureDetailDto,
  RealFixtureSummaryDto,
  RealMatchesListResponse,
  ScoreboardSummaryDto,
  SquadPlayerDto,
  StandingEntryDto,
  TeamDto,
} from '../contract'
import { mapSportmonksBall, type RawSportmonksBall } from './sportmonks'

const BASE_URL = 'https://cricket.sportmonks.com/api/v2.0'
const REQUEST_TIMEOUT_MS = 10_000
const INDIA_PATTERN =
  /\b(india|indian|ind|ipl|bcci|ranji|syed mushtaq|vijay hazare|duleep|wpl|csk|mi|rcb|kkr|srh|rr|dc|pbks|lsg|gt)\b/i
const NOT_IN_PLAY_STATUS =
  /^(ns|finished|aban\.?|cancl\.?|postp\.?|tba|cancelled|abandoned|postponed)$/i

const TTL = {
  live: 20_000,
  detail: 25_000,
  fixtures: 300_000,
  standings: 300_000,
  catalog: 3_600_000,
} as const

type CacheEntry<T> = { value: T; expiresAt: number }

function isTrulyInPlay(status: string, liveFlag?: boolean): boolean {
  if (!status) return Boolean(liveFlag)
  if (NOT_IN_PLAY_STATUS.test(status.trim())) return false
  return Boolean(liveFlag) || /inning|live|break|lunch|tea|stumps|int\./i.test(status)
}

function isFinished(status: string): boolean {
  return /^(finished|aban\.?|cancl\.?|postp\.?|completed|result)$/i.test(status.trim())
}

function isUpcoming(status: string, startingAt?: string | null): boolean {
  if (/^(ns|tba|delayed)$/i.test(status.trim())) return true
  if (!startingAt) return false
  const ms = Date.parse(startingAt)
  return Number.isFinite(ms) && ms > Date.now() && !isFinished(status) && !isTrulyInPlay(status)
}

function matchesFormatFilter(match: RealFixtureSummaryDto, format: string): boolean {
  const fmt = format.trim().toLowerCase()
  if (!fmt) return true
  if (fmt === 'ipl') {
    return (
      match.leagueId === 1 ||
      /\b(ipl|indian premier league)\b/i.test(
        `${match.league} ${match.leagueCode ?? ''} ${match.round ?? ''}`,
      )
    )
  }
  return match.type.toLowerCase().includes(fmt)
}

function safeStr(v: unknown, fallback = ''): string {
  return typeof v === 'string' && v.trim() ? v.trim() : fallback
}

function safeNum(v: unknown, fallback = 0): number {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function formatDismissalFromMap(
  rawBat: Record<string, unknown>,
  playerNames: Map<number, string>,
  wicketNames: Map<number, string>,
): { dismissal: string; isOut: boolean } {
  const active = rawBat.active === true
  const wicketId = typeof rawBat.wicket_id === 'number' ? rawBat.wicket_id : null
  const scoreId = typeof rawBat.score_id === 'number' ? rawBat.score_id : null
  const bowlerId = typeof rawBat.bowling_player_id === 'number' ? rawBat.bowling_player_id : null
  const catcherId = typeof rawBat.catch_stump_player_id === 'number' ? rawBat.catch_stump_player_id : null
  const runoutId = typeof rawBat.runout_by_id === 'number' ? rawBat.runout_by_id : null

  if (!wicketId && !scoreId && !rawBat.fow_score && !rawBat.fow_balls) {
    return { dismissal: active ? 'not out*' : 'not out', isOut: false }
  }
  const bowler = bowlerId ? playerNames.get(bowlerId) : undefined
  const catcher = catcherId ? playerNames.get(catcherId) : undefined
  const runoutBy = runoutId ? playerNames.get(runoutId) : undefined
  const rawLabel = (wicketId ? wicketNames.get(wicketId) : undefined) ?? (scoreId ? wicketNames.get(scoreId) : undefined)
  const lower = (rawLabel ?? '').toLowerCase()

  if (lower.includes('run out') || runoutBy) {
    return { dismissal: runoutBy ? `run out (${runoutBy})` : 'run out', isOut: true }
  }
  if (lower.includes('stump')) {
    return {
      dismissal: `st ${catcher ?? ''} b ${bowler ?? ''}`.replace(/\s+/g, ' ').trim(),
      isOut: true,
    }
  }
  if (lower.includes('catch') || lower.includes('caught') || catcher) {
    return {
      dismissal: catcher && bowler ? `c ${catcher} b ${bowler}` : bowler ? `c & b ${bowler}` : rawLabel || 'caught',
      isOut: true,
    }
  }
  if (lower.includes('lbw')) {
    return { dismissal: bowler ? `lbw b ${bowler}` : 'lbw', isOut: true }
  }
  if (lower.includes('bowled') || bowler) {
    return { dismissal: bowler ? `b ${bowler}` : rawLabel || 'bowled', isOut: true }
  }
  return { dismissal: rawLabel || 'out', isOut: Boolean(wicketId || rawBat.fow_balls) }
}

export function mapFixtureSummary(raw: Record<string, unknown>): RealFixtureSummaryDto | null {
  if (typeof raw.id !== 'number') return null
  const local = (raw.localteam as Record<string, unknown> | null) ?? {}
  const visitor = (raw.visitorteam as Record<string, unknown> | null) ?? {}
  const league = (raw.league as Record<string, unknown> | null) ?? {}
  const venue = (raw.venue as Record<string, unknown> | null) ?? null
  const tossWon = (raw.tosswon as Record<string, unknown> | null) ?? null
  const mom = (raw.manofmatch as Record<string, unknown> | null) ?? null

  const localTeam = {
    id: safeNum(local.id),
    name: safeStr(local.name, 'TBA'),
    code: safeStr(local.code, 'T1'),
    imagePath: typeof local.image_path === 'string' ? local.image_path : null,
  }
  const visitorTeam = {
    id: safeNum(visitor.id),
    name: safeStr(visitor.name, 'TBA'),
    code: safeStr(visitor.code, 'T2'),
    imagePath: typeof visitor.image_path === 'string' ? visitor.image_path : null,
  }
  const teamNameById = new Map<number, string>([
    [localTeam.id, localTeam.code || localTeam.name],
    [visitorTeam.id, visitorTeam.code || visitorTeam.name],
  ])

  const runsRaw = Array.isArray(raw.runs) ? (raw.runs as Record<string, unknown>[]) : []
  const scores = runsRaw
    .map((r) => ({
      teamId: typeof r.team_id === 'number' ? r.team_id : null,
      teamName:
        (typeof r.team_id === 'number' ? teamNameById.get(r.team_id) : undefined) ?? 'Team',
      inning: safeNum(r.inning, 1),
      score: safeNum(r.score),
      wickets: safeNum(r.wickets),
      overs: safeNum(r.overs),
    }))
    .sort((a, b) => a.inning - b.inning)

  const leagueName = safeStr(league.name, 'Cricket')
  const venueParts = venue ? [safeStr(venue.name), safeStr(venue.city)].filter(Boolean) : []
  const status = safeStr(raw.status, 'Scheduled')
  const round = safeStr(raw.round) || null
  const isIndiaRelated = INDIA_PATTERN.test(
    `${leagueName} ${localTeam.name} ${localTeam.code} ${visitorTeam.name} ${visitorTeam.code} ${round ?? ''}`,
  )

  return {
    id: raw.id,
    leagueId: typeof raw.league_id === 'number' ? raw.league_id : null,
    seasonId: typeof raw.season_id === 'number' ? raw.season_id : null,
    league: leagueName,
    leagueCode: safeStr(league.code) || null,
    leagueImagePath: typeof league.image_path === 'string' ? league.image_path : null,
    type: safeStr(raw.type, 'Match'),
    round,
    status,
    note: safeStr(raw.note) || null,
    live: isTrulyInPlay(status, raw.live === true),
    venue: venueParts.length > 0 ? venueParts.join(', ') : null,
    startingAt: typeof raw.starting_at === 'string' ? raw.starting_at : null,
    localTeam,
    visitorTeam,
    winnerTeamId: typeof raw.winner_team_id === 'number' ? raw.winner_team_id : null,
    tossWinner: tossWon ? safeStr(tossWon.name) || null : null,
    tossDecision: safeStr(raw.elected) || null,
    manOfMatch: mom ? safeStr(mom.fullname) || null : null,
    scores,
    isIndiaRelated,
  }
}

export function mapFixtureDetail(raw: Record<string, unknown>, nowIso: string): RealFixtureDetailDto | null {
  const summary = mapFixtureSummary(raw)
  if (!summary) return null

  const playerNames = new Map<number, string>()
  const lineupRaw = Array.isArray(raw.lineup) ? (raw.lineup as Record<string, unknown>[]) : []
  const lineup: LineupPlayerDto[] = lineupRaw.map((p) => {
    const id = safeNum(p.id)
    const name = safeStr(p.fullname, `${safeStr(p.firstname)} ${safeStr(p.lastname)}`.trim() || 'Player')
    if (id) playerNames.set(id, name)
    const meta = (p.lineup as Record<string, unknown> | null) ?? {}
    const pos = (p.position as Record<string, unknown> | null) ?? null
    return {
      id,
      teamId: typeof meta.team_id === 'number' ? meta.team_id : null,
      name,
      imagePath: typeof p.image_path === 'string' ? p.image_path : null,
      position: pos ? safeStr(pos.name) || null : null,
      battingStyle: safeStr(p.battingstyle) || null,
      bowlingStyle: safeStr(p.bowlingstyle) || null,
      isCaptain: meta.captain === true,
      isWicketkeeper: meta.wicketkeeper === true,
      isSubstitute: meta.substitution === true,
    }
  })

  const ballsRaw = Array.isArray(raw.balls) ? (raw.balls as RawSportmonksBall[]) : []
  const wicketNames = new Map<number, string>()
  for (const b of ballsRaw) {
    const bScore = (b as unknown as { score?: { id?: number; name?: string } }).score
    if (bScore && typeof bScore.id === 'number' && bScore.name) {
      wicketNames.set(bScore.id, bScore.name)
    }
    const bat = b.batsman as { id?: number; fullname?: string } | undefined
    const bowl = b.bowler as { id?: number; fullname?: string } | undefined
    if (bat?.id && bat.fullname) playerNames.set(bat.id, bat.fullname)
    if (bowl?.id && bowl.fullname) playerNames.set(bowl.id, bowl.fullname)
  }

  const battingRaw = Array.isArray(raw.batting) ? (raw.batting as Record<string, unknown>[]) : []
  for (const r of battingRaw) {
    const p = r.batsman as { id?: number; fullname?: string } | undefined
    if (p?.id && p.fullname) playerNames.set(p.id, p.fullname)
  }
  const bowlingRaw = Array.isArray(raw.bowling) ? (raw.bowling as Record<string, unknown>[]) : []
  for (const r of bowlingRaw) {
    const p = r.bowler as { id?: number; fullname?: string } | undefined
    if (p?.id && p.fullname) playerNames.set(p.id, p.fullname)
  }

  const batting: BattingEntryDto[] = battingRaw
    .map((r) => {
      const p = (r.batsman as Record<string, unknown> | null) ?? {}
      const { dismissal, isOut } = formatDismissalFromMap(r, playerNames, wicketNames)
      return {
        playerId: safeNum(r.player_id, safeNum(p.id)),
        name: safeStr(p.fullname, playerNames.get(safeNum(r.player_id)) ?? 'Batter'),
        imagePath: typeof p.image_path === 'string' ? p.image_path : null,
        teamId: safeNum(r.team_id),
        scoreboard: safeStr(r.scoreboard, 'S1'),
        runs: safeNum(r.score),
        balls: safeNum(r.ball),
        fours: safeNum(r.four_x),
        sixes: safeNum(r.six_x),
        strikeRate: safeNum(r.rate),
        dismissal,
        isOut,
        fowScore: typeof r.fow_score === 'number' ? r.fow_score : null,
        fowBalls: typeof r.fow_balls === 'number' ? r.fow_balls : null,
        sort: safeNum(r.sort),
      }
    })
    .sort((a, b) => a.scoreboard.localeCompare(b.scoreboard) || a.sort - b.sort)

  const bowling: BowlingEntryDto[] = bowlingRaw
    .map((r) => {
      const p = (r.bowler as Record<string, unknown> | null) ?? {}
      return {
        playerId: safeNum(r.player_id, safeNum(p.id)),
        name: safeStr(p.fullname, playerNames.get(safeNum(r.player_id)) ?? 'Bowler'),
        imagePath: typeof p.image_path === 'string' ? p.image_path : null,
        teamId: safeNum(r.team_id),
        scoreboard: safeStr(r.scoreboard, 'S1'),
        overs: safeNum(r.overs),
        maidens: safeNum(r.medians),
        runs: safeNum(r.runs),
        wickets: safeNum(r.wickets),
        economy: safeNum(r.rate),
        wides: safeNum(r.wide),
        noballs: safeNum(r.noball),
        sort: safeNum(r.sort),
      }
    })
    .sort((a, b) => a.scoreboard.localeCompare(b.scoreboard) || a.sort - b.sort)

  const teamNameById = new Map<number, string>([
    [summary.localTeam.id, summary.localTeam.name],
    [summary.visitorTeam.id, summary.visitorTeam.name],
  ])
  const sbRaw = Array.isArray(raw.scoreboards) ? (raw.scoreboards as Record<string, unknown>[]) : []
  const scoreboards: ScoreboardSummaryDto[] = sbRaw.map((s) => ({
    scoreboard: safeStr(s.scoreboard, 'S1'),
    teamId: typeof s.team_id === 'number' ? s.team_id : null,
    teamName: (typeof s.team_id === 'number' ? teamNameById.get(s.team_id) : undefined) ?? 'Team',
    type: safeStr(s.type, 'total'),
    total: safeNum(s.total),
    wickets: safeNum(s.wickets),
    overs: safeNum(s.overs),
    wide: safeNum(s.wide),
    noballRuns: safeNum(s.noball_runs),
    bye: safeNum(s.bye),
    legBye: safeNum(s.leg_bye),
    penalty: safeNum(s.penalty),
  }))

  // Map balls newest-first for compact commentary display
  const balls: CommentaryBallDto[] = [...ballsRaw]
    .sort((a, b) => {
      const ia = safeStr(a.scoreboard, 'S1')
      const ib = safeStr(b.scoreboard, 'S1')
      if (ia !== ib) return ib.localeCompare(ia)
      const ba = safeNum(a.ball)
      const bb = safeNum(b.ball)
      if (ba !== bb) return bb - ba
      return safeNum(b.id) - safeNum(a.id)
    })
    .map((b) => {
      const mapped = mapSportmonksBall(b)
      if (!mapped) return null
      const sb = safeStr(b.scoreboard, 'S1')
      const innNum = sb.match(/\d+/)?.[0]
      const innings = (innNum ? Math.min(4, Math.max(1, Number(innNum))) : mapped.innings) as 1 | 2 | 3 | 4
      return {
        id: safeNum(b.id),
        innings,
        scoreboard: sb,
        over: mapped.over,
        ball: mapped.ball,
        legal: mapped.legal,
        teamId: typeof b.team_id === 'number' ? b.team_id : null,
        teamCode: b.team?.code ?? null,
        batter: mapped.batter,
        bowler: mapped.bowler,
        runs: mapped.runs,
        extras: mapped.extras,
        extraType: mapped.extraType,
        wicket: mapped.wicket,
        text: mapped.commentary,
        updatedAt: b.updated_at ?? null,
      }
    })
    .filter((b): b is CommentaryBallDto => b !== null)

  return {
    ...summary,
    batting,
    bowling,
    scoreboards,
    lineup,
    balls,
    hasCommentary: balls.length > 0,
    updatedAt: nowIso,
  }
}

export function createCricketDataService(
  options: {
    getApiKey?: () => string | undefined
    fetchFn?: typeof fetch
    nowFn?: () => number
  } = {},
) {
  const getApiKey = options.getApiKey ?? (() => process.env.SPORTMONKS_API_KEY)
  const fetchFn = options.fetchFn ?? fetch
  const nowFn = options.nowFn ?? Date.now

  const cache = new Map<string, CacheEntry<unknown>>()

  function requireKey(): string | null {
    const k = getApiKey()?.trim()
    return k && k.length > 0 ? k : null
  }

  function sanitizeError(err: unknown, apiKey: string): string {
    const msg = err instanceof Error ? err.message : 'Upstream cricket API error.'
    return msg.replaceAll(apiKey, '[REDACTED]')
  }

  async function cachedFetch<T>(
    cacheKey: string,
    ttlMs: number,
    path: string,
    apiKey: string,
    timeoutMs: number = REQUEST_TIMEOUT_MS,
  ): Promise<T> {
    const now = nowFn()
    const hit = cache.get(cacheKey)
    if (hit && now < hit.expiresAt) {
      return hit.value as T
    }

    const sep = path.includes('?') ? '&' : '?'
    const url = `${BASE_URL}${path}${sep}api_token=${encodeURIComponent(apiKey)}`
    const res = await fetchFn(url, {
      method: 'GET',
      signal: AbortSignal.timeout(timeoutMs),
    })

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        throw new Error('Sportmonks API key rejected. Check SPORTMONKS_API_KEY in backend/.env.')
      }
      if (res.status === 429) {
        if (hit) return hit.value as T
        throw new Error('Sportmonks API rate limit reached. Please try again shortly.')
      }
      throw new Error(`Sportmonks API returned HTTP ${res.status}.`)
    }

    const json = (await res.json()) as { data: T }
    cache.set(cacheKey, { value: json.data, expiresAt: now + ttlMs })
    return json.data
  }

  async function loadAllFixtures(apiKey: string): Promise<RealFixtureSummaryDto[]> {
    const raw = await cachedFetch<Record<string, unknown>[]>(
      'fixtures:all',
      TTL.fixtures,
      '/fixtures?include=localteam,visitorteam,runs,league,venue&sort=-starting_at',
      apiKey,
    )
    return (Array.isArray(raw) ? raw : [])
      .map(mapFixtureSummary)
      .filter((x): x is RealFixtureSummaryDto => x !== null)
  }

  async function loadTeamsMap(apiKey: string): Promise<Map<number, TeamDto>> {
    const teams = await service.getTeams()
    return new Map(teams.map((t) => [t.id, t]))
  }

  const COUNTRY_NAME_ALIASES: Record<string, string> = {
    ireland: 'ireland republic',
    uae: 'united arab emirates',
  }

  async function findRankedWomenTeam(
    teamId: number,
  ): Promise<{ teamId: number; name: string; code: string } | null> {
    const groups = await service.getRankings()
    for (const g of groups) {
      if (g.gender.toLowerCase() !== 'women') continue
      const match = g.teams.find((t) => t.teamId === teamId)
      if (match) return { teamId: match.teamId, name: match.name, code: match.code }
    }
    return null
  }

  async function resolveCountryIdForTeamName(
    teamName: string,
    apiKey: string,
  ): Promise<number | null> {
    const base = teamName
      .replace(/\s+(women's|women|w)$/i, '')
      .trim()
      .toLowerCase()
    if (!base) return null
    const target = COUNTRY_NAME_ALIASES[base] ?? base
    const raw = await cachedFetch<Record<string, unknown>[]>(
      'countries',
      TTL.catalog,
      '/countries',
      apiKey,
    )
    const countries = Array.isArray(raw) ? raw : []
    const exactTarget = countries.find((c) => safeStr(c.name).toLowerCase() === target)
    if (exactTarget && typeof exactTarget.id === 'number') return exactTarget.id
    const exactBase = countries.find((c) => safeStr(c.name).toLowerCase() === base)
    if (exactBase && typeof exactBase.id === 'number') return exactBase.id
    const partial = countries.find((c) => safeStr(c.name).toLowerCase().includes(base))
    return partial && typeof partial.id === 'number' ? partial.id : null
  }

  async function getWomenPlayersByTeamId(
    teamId: number,
    apiKey: string,
    limit: number,
  ): Promise<{ teamName: string; players: SquadPlayerDto[] } | null> {
    const ranked = await findRankedWomenTeam(teamId)
    if (!ranked) return null
    const countryId = await resolveCountryIdForTeamName(ranked.name, apiKey)
    if (!countryId) return { teamName: ranked.name, players: [] }

    const raw = await cachedFetch<Record<string, unknown>[]>(
      `players:country:${countryId}`,
      TTL.catalog,
      `/players?filter[country_id]=${countryId}`,
      apiKey,
      25_000,
    )
    const women = (Array.isArray(raw) ? raw : []).filter(
      (p) => safeStr(p.gender).toLowerCase() === 'f',
    )
    const unique = Array.from(new Map(women.map((p) => [safeNum(p.id), p])).values()).filter(
      (p) => safeNum(p.id) > 0,
    )

    const hasRealPhoto = (p: Record<string, unknown>) =>
      typeof p.image_path === 'string' &&
      p.image_path.trim().length > 0 &&
      !p.image_path.includes('placeholder')

    // Prioritize established international players (real CDN portrait first, then earliest Sportmonks ID).
    unique.sort((a, b) => {
      const aImg = hasRealPhoto(a) ? 0 : 1
      const bImg = hasRealPhoto(b) ? 0 : 1
      if (aImg !== bImg) return aImg - bImg
      return safeNum(a.id) - safeNum(b.id)
    })

    const players: SquadPlayerDto[] = unique.slice(0, limit).map((p) => {
      const pos = (p.position as Record<string, unknown> | null) ?? null
      return {
        id: safeNum(p.id),
        name: safeStr(p.fullname, `${safeStr(p.firstname)} ${safeStr(p.lastname)}`.trim() || 'Player'),
        imagePath: typeof p.image_path === 'string' ? p.image_path : null,
        position: pos ? safeStr(pos.name) || null : null,
        battingStyle: safeStr(p.battingstyle) || null,
        bowlingStyle: safeStr(p.bowlingstyle) || null,
        dateOfBirth: typeof p.dateofbirth === 'string' ? p.dateofbirth : null,
      }
    })
    return { teamName: ranked.name, players }
  }

  const service = {
    isConfigured: () => Boolean(requireKey()),

    async getLiveMatches(): Promise<RealMatchesListResponse> {
      const apiKey = requireKey()
      const updatedAt = new Date(nowFn()).toISOString()
      if (!apiKey) return { configured: false, updatedAt, matches: [] }
      try {
        const raw = await cachedFetch<Record<string, unknown>[]>(
          'livescores',
          TTL.live,
          '/livescores?include=localteam,visitorteam,runs,league,venue,tosswon',
          apiKey,
        )
        const matches = (Array.isArray(raw) ? raw : [])
          .map(mapFixtureSummary)
          .filter((x): x is RealFixtureSummaryDto => x !== null && x.live)
          .sort((a, b) => (a.isIndiaRelated === b.isIndiaRelated ? 0 : a.isIndiaRelated ? -1 : 1))
        return { configured: true, updatedAt, matches }
      } catch (err) {
        return { configured: true, updatedAt, matches: [], error: sanitizeError(err, apiKey) }
      }
    },

    async getResults(filters?: {
      leagueId?: number
      format?: string
      team?: string
      q?: string
      limit?: number
    }): Promise<RealMatchesListResponse> {
      const apiKey = requireKey()
      const updatedAt = new Date(nowFn()).toISOString()
      if (!apiKey) return { configured: false, updatedAt, matches: [] }
      try {
        const all = await loadAllFixtures(apiKey)
        let matches = all.filter((m) => isFinished(m.status))
        if (filters?.leagueId) matches = matches.filter((m) => m.leagueId === filters.leagueId)
        if (filters?.format) {
          matches = matches.filter((m) => matchesFormatFilter(m, filters.format!))
        }
        if (filters?.team) {
          const t = filters.team.toLowerCase()
          matches = matches.filter(
            (m) =>
              m.localTeam.name.toLowerCase().includes(t) ||
              m.localTeam.code.toLowerCase() === t ||
              m.visitorTeam.name.toLowerCase().includes(t) ||
              m.visitorTeam.code.toLowerCase() === t,
          )
        }
        if (filters?.q) {
          const q = filters.q.toLowerCase()
          matches = matches.filter((m) =>
            `${m.league} ${m.localTeam.name} ${m.visitorTeam.name} ${m.venue ?? ''} ${m.note ?? ''}`
              .toLowerCase()
              .includes(q),
          )
        }
        matches.sort((a, b) => {
          const ta = a.startingAt ? Date.parse(a.startingAt) : 0
          const tb = b.startingAt ? Date.parse(b.startingAt) : 0
          return tb - ta
        })
        return {
          configured: true,
          updatedAt,
          matches: matches.slice(0, filters?.limit ?? 40),
        }
      } catch (err) {
        return { configured: true, updatedAt, matches: [], error: sanitizeError(err, apiKey) }
      }
    },

    async getUpcoming(filters?: {
      leagueId?: number
      format?: string
      window?: string
      limit?: number
    }): Promise<RealMatchesListResponse> {
      const apiKey = requireKey()
      const updatedAt = new Date(nowFn()).toISOString()
      if (!apiKey) return { configured: false, updatedAt, matches: [] }
      try {
        const all = await loadAllFixtures(apiKey)
        const now = nowFn()
        let matches = all.filter((m) => isUpcoming(m.status, m.startingAt))
        if (filters?.leagueId) matches = matches.filter((m) => m.leagueId === filters.leagueId)
        if (filters?.format) {
          matches = matches.filter((m) => matchesFormatFilter(m, filters.format!))
        }
        if (filters?.window) {
          const dayMs = 86_400_000
          matches = matches.filter((m) => {
            if (!m.startingAt) return false
            const diff = Date.parse(m.startingAt) - now
            if (filters.window === 'today') return diff >= -dayMs && diff <= dayMs
            if (filters.window === 'tomorrow') return diff > 0 && diff <= 2 * dayMs
            if (filters.window === 'week') return diff >= -dayMs && diff <= 7 * dayMs
            if (filters.window === 'month') return diff >= -dayMs && diff <= 31 * dayMs
            return true
          })
        }
        matches.sort((a, b) => {
          const ta = a.startingAt ? Date.parse(a.startingAt) : Number.MAX_SAFE_INTEGER
          const tb = b.startingAt ? Date.parse(b.startingAt) : Number.MAX_SAFE_INTEGER
          return ta - tb
        })
        return {
          configured: true,
          updatedAt,
          matches: matches.slice(0, filters?.limit ?? 40),
        }
      } catch (err) {
        return { configured: true, updatedAt, matches: [], error: sanitizeError(err, apiKey) }
      }
    },

    async getFixtureDetail(id: number): Promise<RealFixtureDetailDto | null> {
      const apiKey = requireKey()
      if (!apiKey) return null
      const raw = await cachedFetch<Record<string, unknown>>(
        `fixture:${id}`,
        TTL.detail,
        `/fixtures/${id}?include=localteam,visitorteam,runs,league,venue,batting.batsman,bowling.bowler,lineup,balls,scoreboards,tosswon,manofmatch`,
        apiKey,
      )
      return raw ? mapFixtureDetail(raw, new Date(nowFn()).toISOString()) : null
    },

    async getLeagues(): Promise<LeagueDto[]> {
      const apiKey = requireKey()
      if (!apiKey) return []
      const raw = await cachedFetch<Record<string, unknown>[]>(
        'leagues',
        TTL.catalog,
        '/leagues',
        apiKey,
      )
      return (Array.isArray(raw) ? raw : []).map((l) => ({
        id: safeNum(l.id),
        seasonId: typeof l.season_id === 'number' ? l.season_id : null,
        name: safeStr(l.name, 'League'),
        code: safeStr(l.code) || null,
        type: safeStr(l.type) || null,
        imagePath: typeof l.image_path === 'string' ? l.image_path : null,
      }))
    },

    async getStandings(seasonId: number): Promise<StandingEntryDto[]> {
      const apiKey = requireKey()
      if (!apiKey) return []
      const [raw, teamsMap] = await Promise.all([
        cachedFetch<Record<string, unknown>[]>(
          `standings:${seasonId}`,
          TTL.standings,
          `/standings/season/${seasonId}`,
          apiKey,
        ),
        loadTeamsMap(apiKey),
      ])
      return (Array.isArray(raw) ? raw : [])
        .map((s) => {
          const teamId = safeNum(s.team_id)
          const t = teamsMap.get(teamId)
          return {
            position: safeNum(s.position),
            teamId,
            teamName: t?.name ?? `Team ${teamId}`,
            teamCode: t?.code ?? String(teamId),
            teamImagePath: t?.imagePath ?? null,
            played: safeNum(s.played),
            won: safeNum(s.won),
            lost: safeNum(s.lost),
            draw: safeNum(s.draw),
            noResult: safeNum(s.noresult),
            points: safeNum(s.points),
            netRunRate: safeNum(s.netto_run_rate),
            recentForm: Array.isArray(s.recent_form) ? s.recent_form.map(String) : [],
          }
        })
        .sort((a, b) => a.position - b.position)
    },

    async getTeams(): Promise<TeamDto[]> {
      const apiKey = requireKey()
      if (!apiKey) return []
      const raw = await cachedFetch<Record<string, unknown>[]>(
        'teams',
        TTL.catalog,
        '/teams',
        apiKey,
      )
      return (Array.isArray(raw) ? raw : [])
        .map((t) => ({
          id: safeNum(t.id),
          name: safeStr(t.name, 'Team'),
          code: safeStr(t.code, ''),
          imagePath: typeof t.image_path === 'string' ? t.image_path : null,
          nationalTeam: t.national_team === true,
          countryId: typeof t.country_id === 'number' ? t.country_id : null,
        }))
        .sort((a, b) => {
          if (a.nationalTeam !== b.nationalTeam) return a.nationalTeam ? -1 : 1
          return a.name.localeCompare(b.name)
        })
    },

    async getTeamSquad(teamId: number, seasonId: number): Promise<SquadPlayerDto[]> {
      const apiKey = requireKey()
      if (!apiKey) return []
      // Sportmonks v2.0 does not expose women's season squads under /teams/:id/squad/:seasonId;
      // fall back to real country women's player records for ranked women's teams.
      const womenFallback = await getWomenPlayersByTeamId(teamId, apiKey, 40)
      if (womenFallback) {
        return womenFallback.players
      }
      const raw = await cachedFetch<{ squad?: Record<string, unknown>[] }>(
        `squad:${teamId}:${seasonId}`,
        TTL.catalog,
        `/teams/${teamId}/squad/${seasonId}`,
        apiKey,
      )
      const squad = Array.isArray(raw?.squad) ? raw.squad : []
      return squad.map((p) => {
        const pos = (p.position as Record<string, unknown> | null) ?? null
        return {
          id: safeNum(p.id),
          name: safeStr(p.fullname, `${safeStr(p.firstname)} ${safeStr(p.lastname)}`.trim() || 'Player'),
          imagePath: typeof p.image_path === 'string' ? p.image_path : null,
          position: pos ? safeStr(pos.name) || null : null,
          battingStyle: safeStr(p.battingstyle) || null,
          bowlingStyle: safeStr(p.bowlingstyle) || null,
          dateOfBirth: typeof p.dateofbirth === 'string' ? p.dateofbirth : null,
        }
      })
    },

    async getPlayerProfile(playerId: number): Promise<PlayerProfileDto | null> {
      const apiKey = requireKey()
      if (!apiKey) return null
      const p = await cachedFetch<Record<string, unknown>>(
        `player:${playerId}`,
        TTL.catalog,
        `/players/${playerId}?include=country,career,currentteams`,
        apiKey,
      )
      if (!p || typeof p.id !== 'number') return null
      const country = (p.country as Record<string, unknown> | null) ?? null
      const pos = (p.position as Record<string, unknown> | null) ?? null
      const currentTeamsRaw = Array.isArray(p.currentteams)
        ? (p.currentteams as Record<string, unknown>[])
        : []
      const careerRaw = Array.isArray(p.career) ? (p.career as Record<string, unknown>[]) : []

      const career: PlayerCareerStatDto[] = careerRaw.map((c) => {
        const bat = (c.batting as Record<string, unknown> | null) ?? null
        const bowl = (c.bowling as Record<string, unknown> | null) ?? null
        return {
          type: safeStr(c.type, 'Unknown'),
          seasonId: typeof c.season_id === 'number' ? c.season_id : null,
          batting: bat
            ? {
                matches: safeNum(bat.matches),
                innings: safeNum(bat.innings),
                runs: safeNum(bat.runs_scored, safeNum(bat.runs)),
                ballsFaced: safeNum(bat.balls_faced),
                highest: safeNum(bat.highest_inning_score),
                average: safeNum(bat.average),
                strikeRate: safeNum(bat.strike_rate),
                hundreds: safeNum(bat.hundreds),
                fifties: safeNum(bat.fifties),
                fours: safeNum(bat.four_x),
                sixes: safeNum(bat.six_x),
                notOuts: safeNum(bat.not_outs),
              }
            : null,
          bowling: bowl
            ? {
                matches: safeNum(bowl.matches),
                innings: safeNum(bowl.innings),
                overs: safeNum(bowl.overs),
                wickets: safeNum(bowl.wickets),
                runs: safeNum(bowl.runs),
                average: safeNum(bowl.average),
                econRate: safeNum(bowl.econ_rate),
                fiveWickets: safeNum(bowl.five_wickets),
              }
            : null,
        }
      })

      return {
        id: p.id,
        name: safeStr(p.fullname, `${safeStr(p.firstname)} ${safeStr(p.lastname)}`.trim() || 'Player'),
        firstName: safeStr(p.firstname) || null,
        lastName: safeStr(p.lastname) || null,
        imagePath: typeof p.image_path === 'string' ? p.image_path : null,
        country: country ? safeStr(country.name) || null : null,
        dateOfBirth: typeof p.dateofbirth === 'string' ? p.dateofbirth : null,
        position: pos ? safeStr(pos.name) || null : null,
        battingStyle: safeStr(p.battingstyle) || null,
        bowlingStyle: safeStr(p.bowlingstyle) || null,
        currentTeams: currentTeamsRaw.map((t) => ({
          id: safeNum(t.id),
          name: safeStr(t.name, 'Team'),
          code: safeStr(t.code, ''),
          imagePath: typeof t.image_path === 'string' ? t.image_path : null,
        })),
        career,
      }
    },

    async getRankings(): Promise<RankingGroupDto[]> {
      const apiKey = requireKey()
      if (!apiKey) return []
      const raw = await cachedFetch<Record<string, unknown>[]>(
        'rankings',
        TTL.catalog,
        '/team-rankings',
        apiKey,
      )
      return (Array.isArray(raw) ? raw : []).map((g) => {
        const teamList = Array.isArray(g.team) ? (g.team as Record<string, unknown>[]) : []
        return {
          type: safeStr(g.type, 'Unknown'),
          gender: safeStr(g.gender, 'men'),
          updatedAt: typeof g.updated_at === 'string' ? g.updated_at : null,
          teams: teamList
            .map((t) => {
              const r = (t.ranking as Record<string, unknown> | null) ?? {}
              return {
                position: safeNum(r.position, safeNum(t.position)),
                teamId: safeNum(t.id),
                name: safeStr(t.name, 'Team'),
                code: safeStr(t.code, ''),
                imagePath: typeof t.image_path === 'string' ? t.image_path : null,
                points: safeNum(r.points, safeNum(t.points)),
                rating: safeNum(r.rating, safeNum(t.rating)),
              }
            })
            .sort((a, b) => a.position - b.position),
        }
      })
    },

    async getPlayerRankings(
      teamId: number,
      seasonId: number,
      format: string,
      gender?: 'men' | 'women',
    ): Promise<PlayerRankingsResponse> {
      const apiKey = requireKey()
      const updatedAt = new Date(nowFn()).toISOString()
      const normalizedFormat = format.trim() || 'T20I'
      const defaultSourceNote =
        'Ranked by real Sportmonks career statistics (Sportmonks v2.0 does not publish official ICC player rating points).'

      if (!apiKey) {
        return {
          configured: false,
          teamId,
          seasonId,
          format: normalizedFormat,
          gender: gender ?? 'men',
          sourceNote: defaultSourceNote,
          batting: [],
          bowling: [],
          allRounders: [],
          updatedAt,
        }
      }

      const genderKey = gender ?? 'auto'
      const cacheKey = `player-rankings:${genderKey}:${teamId}:${seasonId}:${normalizedFormat.toUpperCase()}`
      const hit = cache.get(cacheKey)
      if (hit && nowFn() < hit.expiresAt) {
        return hit.value as PlayerRankingsResponse
      }

      try {
        const rankedWomen =
          gender === 'men' ? null : await findRankedWomenTeam(teamId).catch(() => null)
        const isWomen = gender === 'women' || Boolean(rankedWomen)
        const sourceNote = isWomen
          ? "Ranked by real Sportmonks career statistics from country women's player records (Sportmonks v2.0 does not expose women's season squads or official ICC player rating points)."
          : defaultSourceNote

        let rawSquad: SquadPlayerDto[] = []
        let teamName: string | undefined = rankedWomen?.name

        if (isWomen) {
          const womenRes = await getWomenPlayersByTeamId(teamId, apiKey, 24)
          rawSquad = womenRes?.players ?? []
          teamName = womenRes?.teamName ?? teamName
        } else {
          rawSquad = await service.getTeamSquad(teamId, seasonId)
        }

        const uniqueSquad = Array.from(
          new Map(rawSquad.map((p) => [p.id, p])).values(),
        ).slice(0, 24)

        // Fetch profiles in small batches of 6 to respect upstream concurrency/rate limits.
        const profiles: PlayerProfileDto[] = []
        for (let i = 0; i < uniqueSquad.length; i += 6) {
          const chunk = uniqueSquad.slice(i, i + 6)
          const settled = await Promise.allSettled(
            chunk.map((p) => service.getPlayerProfile(p.id)),
          )
          for (const res of settled) {
            if (res.status === 'fulfilled' && res.value) {
              profiles.push(res.value)
            }
          }
        }

        const wantFmt = normalizedFormat.toUpperCase()
        const rawEntries = profiles
          .map((p) => {
            const matchingRaw = p.career.filter((c) => {
              const t = c.type.toUpperCase()
              if (wantFmt === 'TEST') return t === 'TEST' || t === 'TEST/5DAY'
              return t === wantFmt
            })
            if (matchingRaw.length === 0) return null

            // Avoid double-counting when Sportmonks returns both "Test" and "Test/5day" for the same season.
            const matchingRows =
              wantFmt === 'TEST'
                ? Array.from(
                    matchingRaw
                      .reduce((map, row) => {
                        const key = row.seasonId !== null ? String(row.seasonId) : `null:${row.type}`
                        const existing = map.get(key)
                        if (!existing || row.type.toUpperCase() === 'TEST') {
                          map.set(key, row)
                        }
                        return map
                      }, new Map<string, PlayerCareerStatDto>())
                      .values(),
                  )
                : matchingRaw

            let batMatches = 0
            let batInnings = 0
            let notOuts = 0
            let runs = 0
            let balls = 0
            let fifties = 0
            let hundreds = 0

            let bowlMatches = 0
            let bowlOvers = 0
            let wickets = 0
            let bowlRuns = 0
            let fiveWickets = 0

            for (const row of matchingRows) {
              if (row.batting) {
                batMatches += row.batting.matches
                batInnings += row.batting.innings
                notOuts += row.batting.notOuts
                runs += row.batting.runs
                balls += row.batting.ballsFaced
                fifties += row.batting.fifties
                hundreds += row.batting.hundreds
              }
              if (row.bowling) {
                bowlMatches += row.bowling.matches
                bowlOvers += row.bowling.overs
                wickets += row.bowling.wickets
                bowlRuns += row.bowling.runs
                fiveWickets += row.bowling.fiveWickets
              }
            }

            const matches = Math.max(batMatches, bowlMatches)
            if (matches === 0) return null

            const outs = batInnings - notOuts
            const battingAvg = outs > 0 ? Math.round((runs / outs) * 100) / 100 : runs > 0 ? runs : 0
            const strikeRate = balls > 0 ? Math.round(((runs * 100) / balls) * 10) / 10 : 0
            const bowlingAvg = wickets > 0 ? Math.round((bowlRuns / wickets) * 100) / 100 : 0
            const economy = bowlOvers > 0 ? Math.round((bowlRuns / bowlOvers) * 100) / 100 : 0

            // Transparent career-impact score computed purely from verified Sportmonks figures.
            const batScore =
              runs * 0.4 + battingAvg * 4 + fifties * 12 + hundreds * 30 + (wantFmt.includes('T20') ? strikeRate * 0.6 : 0)
            const bowlScore =
              wickets * 14 + fiveWickets * 30 + (economy > 0 ? Math.max(0, 12 - economy) * 8 : 0)

            return {
              playerId: p.id,
              name: p.name,
              imagePath: p.imagePath,
              position: p.position,
              matches,
              runs,
              battingAvg,
              strikeRate,
              fifties,
              hundreds,
              wickets,
              bowlingAvg,
              economy,
              fiveWickets,
              batScore: Math.round(batScore),
              bowlScore: Math.round(bowlScore),
              allScore: Math.round(batScore * 0.55 + bowlScore * 0.55),
            }
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)

        const batting: PlayerRankingEntryDto[] = [...rawEntries]
          .filter((e) => e.runs > 0)
          .sort((a, b) => b.runs - a.runs || b.batScore - a.batScore)
          .map((e, idx) => ({
            rank: idx + 1,
            playerId: e.playerId,
            name: e.name,
            imagePath: e.imagePath,
            position: e.position,
            matches: e.matches,
            performanceScore: e.batScore,
            runs: e.runs,
            battingAvg: e.battingAvg,
            strikeRate: e.strikeRate,
            fifties: e.fifties,
            hundreds: e.hundreds,
            wickets: e.wickets,
            bowlingAvg: e.bowlingAvg,
            economy: e.economy,
            fiveWickets: e.fiveWickets,
          }))

        const bowling: PlayerRankingEntryDto[] = [...rawEntries]
          .filter((e) => e.wickets > 0)
          .sort((a, b) => b.wickets - a.wickets || b.bowlScore - a.bowlScore)
          .map((e, idx) => ({
            rank: idx + 1,
            playerId: e.playerId,
            name: e.name,
            imagePath: e.imagePath,
            position: e.position,
            matches: e.matches,
            performanceScore: e.bowlScore,
            runs: e.runs,
            battingAvg: e.battingAvg,
            strikeRate: e.strikeRate,
            fifties: e.fifties,
            hundreds: e.hundreds,
            wickets: e.wickets,
            bowlingAvg: e.bowlingAvg,
            economy: e.economy,
            fiveWickets: e.fiveWickets,
          }))

        const allRounders: PlayerRankingEntryDto[] = [...rawEntries]
          .filter((e) => e.runs > 0 && e.wickets > 0)
          .sort((a, b) => b.allScore - a.allScore)
          .map((e, idx) => ({
            rank: idx + 1,
            playerId: e.playerId,
            name: e.name,
            imagePath: e.imagePath,
            position: e.position,
            matches: e.matches,
            performanceScore: e.allScore,
            runs: e.runs,
            battingAvg: e.battingAvg,
            strikeRate: e.strikeRate,
            fifties: e.fifties,
            hundreds: e.hundreds,
            wickets: e.wickets,
            bowlingAvg: e.bowlingAvg,
            economy: e.economy,
            fiveWickets: e.fiveWickets,
          }))

        const value: PlayerRankingsResponse = {
          configured: true,
          teamId,
          seasonId,
          format: normalizedFormat,
          gender: isWomen ? 'women' : 'men',
          teamName,
          sourceNote,
          batting,
          bowling,
          allRounders,
          updatedAt,
        }
        cache.set(cacheKey, { value, expiresAt: nowFn() + 900_000 })
        return value
      } catch (err) {
        return {
          configured: true,
          teamId,
          seasonId,
          format: normalizedFormat,
          gender: gender ?? 'men',
          sourceNote: defaultSourceNote,
          batting: [],
          bowling: [],
          allRounders: [],
          updatedAt,
          error: sanitizeError(err, apiKey),
        }
      }
    },

    async search(query: string): Promise<GlobalSearchResponse> {
      const apiKey = requireKey()
      const q = query.trim()
      const updatedAt = new Date(nowFn()).toISOString()
      if (!apiKey || !q) {
        return { configured: Boolean(apiKey), query: q, matches: [], teams: [], series: [], updatedAt }
      }
      const lower = q.toLowerCase()
      const [allFixtures, allTeams, allLeagues] = await Promise.all([
        loadAllFixtures(apiKey),
        service.getTeams(),
        service.getLeagues(),
      ])
      return {
        configured: true,
        query: q,
        matches: allFixtures
          .filter((m) =>
            `${m.localTeam.name} ${m.localTeam.code} ${m.visitorTeam.name} ${m.visitorTeam.code} ${m.league} ${m.venue ?? ''}`
              .toLowerCase()
              .includes(lower),
          )
          .slice(0, 15),
        teams: allTeams
          .filter((t) => `${t.name} ${t.code}`.toLowerCase().includes(lower))
          .slice(0, 15),
        series: allLeagues
          .filter((l) => `${l.name} ${l.code ?? ''}`.toLowerCase().includes(lower))
          .slice(0, 10),
        updatedAt,
      }
    },

    clearCache() {
      cache.clear()
    },
  }

  return service
}
