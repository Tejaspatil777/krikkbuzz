import { API_URL } from './config'
import type {
  ApiError,
  AskRequest,
  AskResponse,
  AuthResponse,
  BallsResponse,
  ChatRequest,
  ChatResponse,
  GlobalSearchResponse,
  GoogleAuthRequest,
  LeaderboardResponse,
  LeagueDto,
  LiveExternalMatchesResponse,
  LoginRequest,
  MatchDetailResponse,
  PlayerProfileDto,
  PlayerRankingsResponse,
  PredictRequest,
  PredictResponse,
  RankingGroupDto,
  RealFixtureDetailDto,
  RealMatchesListResponse,
  SignupRequest,
  SimulateRequest,
  SimulateResponse,
  SquadPlayerDto,
  StandingEntryDto,
  TeamDto,
} from './types'

export class ApiClientError extends Error {
  readonly status: number
  readonly code: string
  readonly retryAfter: number | null

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfter: number | null = null,
  ) {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
    this.retryAfter = retryAfter
  }
}

function parseRetryAfter(header: string | null): number | null {
  if (!header) return null
  const seconds = Number(header.trim())
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds)
  const dateMs = Date.parse(header)
  if (Number.isFinite(dateMs)) {
    return Math.max(0, Math.ceil((dateMs - Date.now()) / 1000))
  }
  return null
}

async function apiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST'
    body?: unknown
    token?: string | null
    signal?: AbortSignal
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`
  }

  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err
    }
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server. Check your connection and try again.',
    )
  }

  const retryAfter = parseRetryAfter(res.headers.get('Retry-After'))

  let data: unknown = null
  const contentType = res.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    try {
      data = await res.json()
    } catch {
      data = null
    }
  } else {
    try {
      const text = await res.text()
      data = text ? { error: { code: 'HTTP_ERROR', message: text } } : null
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    const apiErr = data as Partial<ApiError> | null
    const code = apiErr?.error?.code ?? `HTTP_${res.status}`
    const message =
      apiErr?.error?.message ??
      (res.status === 401
        ? 'Please sign in to continue.'
        : res.status === 403
          ? 'You do not have permission to perform this action.'
          : res.status === 429
            ? 'Too many requests. Please wait a moment and try again.'
            : `Request failed (${res.status}).`)
    throw new ApiClientError(res.status, code, message, retryAfter)
  }

  return data as T
}

export function signup(req: SignupRequest): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/signup', { method: 'POST', body: req })
}

export function login(req: LoginRequest): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/login', { method: 'POST', body: req })
}

export function googleLogin(req: GoogleAuthRequest): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/google', { method: 'POST', body: req })
}

export function requestEmailOtp(email: string): Promise<{ ok: boolean; message: string }> {
  return apiFetch<{ ok: boolean; message: string }>('/api/auth/otp/request', {
    method: 'POST',
    body: { email },
  })
}

export function verifyEmailOtp(payload: {
  email: string
  otp: string
  newPassword?: string
}): Promise<AuthResponse> {
  return apiFetch<AuthResponse>('/api/auth/otp/verify', { method: 'POST', body: payload })
}

export function getMatch(matchId = 'demo', signal?: AbortSignal): Promise<MatchDetailResponse> {
  return apiFetch<MatchDetailResponse>(`/api/matches/${encodeURIComponent(matchId)}`, { signal })
}

export function getBalls(
  matchId = 'demo',
  since = 0,
  signal?: AbortSignal,
  limit?: number,
): Promise<BallsResponse> {
  const limitParam = limit !== undefined ? `&limit=${encodeURIComponent(String(limit))}` : ''
  return apiFetch<BallsResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}${limitParam}`,
    { signal },
  )
}

export function submitPrediction(
  matchId: string,
  req: PredictRequest,
  token: string,
): Promise<PredictResponse> {
  return apiFetch<PredictResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/predictions`,
    { method: 'POST', body: req, token },
  )
}

export function getLeaderboard(
  matchId = 'demo',
  signal?: AbortSignal,
  scope: 'cycle' | 'all' = 'cycle',
): Promise<LeaderboardResponse> {
  const qs = scope === 'all' ? '?scope=all' : ''
  return apiFetch<LeaderboardResponse>(
    `/api/matches/${encodeURIComponent(matchId)}/leaderboard${qs}`,
    { signal },
  )
}

export function sendChat(
  matchId: string,
  req: ChatRequest,
  token: string,
): Promise<ChatResponse> {
  return apiFetch<ChatResponse>(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
    method: 'POST',
    body: req,
    token,
  })
}

export function askMatch(
  matchId: string,
  req: AskRequest,
  token: string,
): Promise<AskResponse> {
  return apiFetch<AskResponse>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
    method: 'POST',
    body: req,
    token,
  })
}

export function simulate(
  matchId: string,
  req: SimulateRequest,
  token: string,
): Promise<SimulateResponse> {
  return apiFetch<SimulateResponse>(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
    method: 'POST',
    body: req,
    token,
  })
}

export function getExternalLiveScores(
  signal?: AbortSignal,
): Promise<LiveExternalMatchesResponse> {
  return apiFetch<LiveExternalMatchesResponse>('/api/live-scores', { signal })
}

export function getCricketLive(signal?: AbortSignal): Promise<RealMatchesListResponse> {
  return apiFetch<RealMatchesListResponse>('/api/cricket/live', { signal })
}

export function getCricketResults(
  params?: { leagueId?: number; format?: string; team?: string; q?: string; limit?: number },
  signal?: AbortSignal,
): Promise<RealMatchesListResponse> {
  const sp = new URLSearchParams()
  if (params?.leagueId) sp.set('leagueId', String(params.leagueId))
  if (params?.format) sp.set('format', params.format)
  if (params?.team) sp.set('team', params.team)
  if (params?.q) sp.set('q', params.q)
  if (params?.limit) sp.set('limit', String(params.limit))
  const qs = sp.toString()
  return apiFetch<RealMatchesListResponse>(`/api/cricket/results${qs ? `?${qs}` : ''}`, { signal })
}

export function getCricketUpcoming(
  params?: { leagueId?: number; format?: string; window?: string; limit?: number },
  signal?: AbortSignal,
): Promise<RealMatchesListResponse> {
  const sp = new URLSearchParams()
  if (params?.leagueId) sp.set('leagueId', String(params.leagueId))
  if (params?.format) sp.set('format', params.format)
  if (params?.window) sp.set('window', params.window)
  if (params?.limit) sp.set('limit', String(params.limit))
  const qs = sp.toString()
  return apiFetch<RealMatchesListResponse>(`/api/cricket/upcoming${qs ? `?${qs}` : ''}`, { signal })
}

export function getCricketSeries(
  signal?: AbortSignal,
): Promise<{ configured: boolean; series: LeagueDto[]; error?: string }> {
  return apiFetch<{ configured: boolean; series: LeagueDto[]; error?: string }>(
    '/api/cricket/series',
    { signal },
  )
}

export function searchCricket(
  query: string,
  signal?: AbortSignal,
): Promise<GlobalSearchResponse> {
  return apiFetch<GlobalSearchResponse>(
    `/api/cricket/search?q=${encodeURIComponent(query)}`,
    { signal },
  )
}

export function getCricketMatchDetail(
  id: number | string,
  signal?: AbortSignal,
): Promise<RealFixtureDetailDto> {
  return apiFetch<RealFixtureDetailDto>(
    `/api/cricket/matches/${encodeURIComponent(String(id))}`,
    { signal },
  )
}

export function getCricketTeams(
  signal?: AbortSignal,
): Promise<{ configured: boolean; teams: TeamDto[]; error?: string }> {
  return apiFetch<{ configured: boolean; teams: TeamDto[]; error?: string }>(
    '/api/cricket/teams',
    { signal },
  )
}

export function getCricketTeamSquad(
  teamId: number | string,
  seasonId?: number | string,
  signal?: AbortSignal,
): Promise<{ configured: boolean; seasonId: number; squad: SquadPlayerDto[]; error?: string }> {
  const qs = seasonId ? `?seasonId=${encodeURIComponent(String(seasonId))}` : ''
  return apiFetch<{ configured: boolean; seasonId: number; squad: SquadPlayerDto[]; error?: string }>(
    `/api/cricket/teams/${encodeURIComponent(String(teamId))}/squad${qs}`,
    { signal },
  )
}

export function getCricketPlayerProfile(
  playerId: number | string,
  signal?: AbortSignal,
): Promise<PlayerProfileDto> {
  return apiFetch<PlayerProfileDto>(
    `/api/cricket/players/${encodeURIComponent(String(playerId))}`,
    { signal },
  )
}

export function getCricketStandings(
  seasonId: number | string,
  signal?: AbortSignal,
): Promise<{ configured: boolean; standings: StandingEntryDto[]; error?: string }> {
  return apiFetch<{ configured: boolean; standings: StandingEntryDto[]; error?: string }>(
    `/api/cricket/series/${encodeURIComponent(String(seasonId))}/standings`,
    { signal },
  )
}

export function getCricketRankings(
  signal?: AbortSignal,
): Promise<{ configured: boolean; rankings: RankingGroupDto[]; error?: string }> {
  return apiFetch<{ configured: boolean; rankings: RankingGroupDto[]; error?: string }>(
    '/api/cricket/rankings',
    { signal },
  )
}

export function getCricketPlayerRankings(
  params: {
    teamId: number | string
    seasonId?: number | string
    format: string
    gender?: 'men' | 'women'
  },
  signal?: AbortSignal,
): Promise<PlayerRankingsResponse> {
  const sp = new URLSearchParams({
    teamId: String(params.teamId),
    format: params.format,
  })
  if (params.seasonId) sp.set('seasonId', String(params.seasonId))
  if (params.gender) sp.set('gender', params.gender)
  return apiFetch<PlayerRankingsResponse>(`/api/cricket/player-rankings?${sp.toString()}`, {
    signal,
  })
}
