export type Role = 'fan' | 'admin'
export type Bucket = '0-5' | '6-10' | '11+'
export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null

export interface ApiError {
  error: {
    code: string
    message: string
  }
}

export interface UserDto {
  id: string
  email: string
  name: string
  role: Role
}

export interface AuthResponse {
  token: string
  user: UserDto
}

export interface SignupRequest {
  email: string
  password: string
  name: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface GoogleAuthRequest {
  idToken: string
}

export interface ScoreDto {
  runs: number
  wickets: number
  overs: string
  runRate: number
}

export interface MatchDto {
  id: string
  teams: [string, string]
  status: 'live' | 'completed'
  cycle: number
  innings: 1 | 2
  target: number | null
  score: ScoreDto
  lastSeq: number
}

export interface OpenOverDto {
  innings: 1 | 2
  over: number
}

export interface MatchDetailResponse {
  match: MatchDto
  score: ScoreDto
  openOvers: OpenOverDto[]
}

export interface BallDto {
  seq: number
  matchId: string
  cycle: number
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
  score: ScoreDto
  commentary?: string | null
  ts: string
}

export interface BallsResponse {
  balls: BallDto[]
}

export interface PredictRequest {
  innings: 1 | 2
  over: number
  bucket: Bucket
}

export interface PredictionDto {
  id: string
  innings: 1 | 2
  over: number
  bucket: Bucket
  points: number | null
  createdAt: string
}

export interface PredictResponse {
  prediction: PredictionDto
}

export interface LeaderboardEntry {
  rank: number
  userId: string
  name: string
  points: number
  exact: number
  near: number
}

export interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[]
}

export interface ChatRequest {
  text: string
}

export interface ChatMessageDto {
  id: string
  userId: string
  name: string
  text: string
  createdAt: string
}

export interface ChatResponse {
  message: ChatMessageDto
}

export interface AskRequest {
  question: string
}

export interface AskResponse {
  answer: string
}

export interface SimulateRequest {
  action?: 'ball' | 'pause' | 'resume'
}

export interface SimulateResponse {
  ok: true
  seq: number
}

export type WsMessage =
  | ({ type: 'ball' } & BallDto)
  | { type: 'commentary'; seq: number; text: string; source: 'llm' | 'template' }
  | { type: 'chat'; message: ChatMessageDto }
  | { type: 'prediction_window'; openOvers: OpenOverDto[] }
  | { type: 'leaderboard'; leaderboard: LeaderboardEntry[] }
  | {
      type: 'summary'
      cycle: number
      innings: 1 | 2
      text: string
      highlights: string[]
    }

export interface ExternalMatchScoreDto {
  teamId: number | null
  teamName: string
  inning: number
  score: number
  wickets: number
  overs: number
}

export interface ExternalMatchDto {
  id: number
  league: string
  type: string
  round: string | null
  status: string
  note: string | null
  live: boolean
  venue: string | null
  startingAt: string | null
  localTeam: { id: number; name: string; code: string; imagePath: string | null }
  visitorTeam: { id: number; name: string; code: string; imagePath: string | null }
  scores: ExternalMatchScoreDto[]
  isIndiaRelated: boolean
}

export interface LiveExternalMatchesResponse {
  configured: boolean
  source: 'livescores' | 'fixtures' | 'none'
  updatedAt: string
  matches: ExternalMatchDto[]
  error?: string
}

export interface BattingEntryDto {
  playerId: number
  name: string
  imagePath: string | null
  teamId: number
  scoreboard: string
  runs: number
  balls: number
  fours: number
  sixes: number
  strikeRate: number
  dismissal: string
  isOut: boolean
  fowScore: number | null
  fowBalls: number | null
  sort: number
}

export interface BowlingEntryDto {
  playerId: number
  name: string
  imagePath: string | null
  teamId: number
  scoreboard: string
  overs: number
  maidens: number
  runs: number
  wickets: number
  economy: number
  wides: number
  noballs: number
  sort: number
}

export interface ScoreboardSummaryDto {
  scoreboard: string
  teamId: number | null
  teamName: string
  type: 'total' | 'extra' | string
  total: number
  wickets: number
  overs: number
  wide: number
  noballRuns: number
  bye: number
  legBye: number
  penalty: number
}

export interface LineupPlayerDto {
  id: number
  teamId: number | null
  name: string
  imagePath: string | null
  position: string | null
  battingStyle: string | null
  bowlingStyle: string | null
  isCaptain: boolean
  isWicketkeeper: boolean
  isSubstitute: boolean
}

export interface CommentaryBallDto {
  id: number
  innings: 1 | 2 | 3 | 4
  scoreboard: string
  over: number
  ball: number
  legal: boolean
  teamId: number | null
  teamCode: string | null
  batter: string
  bowler: string
  runs: number
  extras: number
  extraType: ExtraType
  wicket: string | null
  text: string
  updatedAt: string | null
}

export interface RealFixtureSummaryDto {
  id: number
  leagueId: number | null
  seasonId: number | null
  league: string
  leagueCode: string | null
  leagueImagePath: string | null
  type: string
  round: string | null
  status: string
  note: string | null
  live: boolean
  venue: string | null
  startingAt: string | null
  localTeam: { id: number; name: string; code: string; imagePath: string | null }
  visitorTeam: { id: number; name: string; code: string; imagePath: string | null }
  winnerTeamId: number | null
  tossWinner: string | null
  tossDecision: string | null
  manOfMatch: string | null
  scores: ExternalMatchScoreDto[]
  isIndiaRelated: boolean
}

export interface RealFixtureDetailDto extends RealFixtureSummaryDto {
  batting: BattingEntryDto[]
  bowling: BowlingEntryDto[]
  scoreboards: ScoreboardSummaryDto[]
  lineup: LineupPlayerDto[]
  balls: CommentaryBallDto[]
  hasCommentary: boolean
  updatedAt: string
}

export interface RealMatchesListResponse {
  configured: boolean
  updatedAt: string
  matches: RealFixtureSummaryDto[]
  error?: string
}

export interface LeagueDto {
  id: number
  seasonId: number | null
  name: string
  code: string | null
  type: string | null
  imagePath: string | null
}

export interface StandingEntryDto {
  position: number
  teamId: number
  teamName: string
  teamCode: string
  teamImagePath: string | null
  played: number
  won: number
  lost: number
  draw: number
  noResult: number
  points: number
  netRunRate: number
  recentForm: string[]
}

export interface TeamDto {
  id: number
  name: string
  code: string
  imagePath: string | null
  nationalTeam: boolean
  countryId: number | null
}

export interface SquadPlayerDto {
  id: number
  name: string
  imagePath: string | null
  position: string | null
  battingStyle: string | null
  bowlingStyle: string | null
  dateOfBirth: string | null
}

export interface PlayerCareerStatDto {
  type: string
  seasonId: number | null
  batting: {
    matches: number
    innings: number
    runs: number
    ballsFaced: number
    highest: number
    average: number
    strikeRate: number
    hundreds: number
    fifties: number
    fours: number
    sixes: number
    notOuts: number
  } | null
  bowling: {
    matches: number
    innings: number
    overs: number
    wickets: number
    runs: number
    average: number
    econRate: number
    fiveWickets: number
  } | null
}

export interface PlayerProfileDto {
  id: number
  name: string
  firstName: string | null
  lastName: string | null
  imagePath: string | null
  country: string | null
  dateOfBirth: string | null
  position: string | null
  battingStyle: string | null
  bowlingStyle: string | null
  currentTeams: { id: number; name: string; code: string; imagePath: string | null }[]
  career: PlayerCareerStatDto[]
}

export interface RankingGroupDto {
  type: string
  gender: string
  updatedAt: string | null
  teams: {
    position: number
    teamId: number
    name: string
    code: string
    imagePath: string | null
    points: number
    rating: number
  }[]
}

export interface GlobalSearchResponse {
  configured: boolean
  query: string
  matches: RealFixtureSummaryDto[]
  teams: TeamDto[]
  series: LeagueDto[]
  updatedAt: string
}

export interface PlayerRankingEntryDto {
  rank: number
  playerId: number
  name: string
  imagePath: string | null
  position: string | null
  matches: number
  performanceScore: number
  // Batting metrics (from real Sportmonks career rows)
  runs: number
  battingAvg: number
  strikeRate: number
  fifties: number
  hundreds: number
  // Bowling metrics (from real Sportmonks career rows)
  wickets: number
  bowlingAvg: number
  economy: number
  fiveWickets: number
}

export interface PlayerRankingsResponse {
  configured: boolean
  teamId: number
  seasonId: number
  format: string
  gender?: 'men' | 'women'
  teamName?: string
  sourceNote: string
  batting: PlayerRankingEntryDto[]
  bowling: PlayerRankingEntryDto[]
  allRounders: PlayerRankingEntryDto[]
  updatedAt: string
  error?: string
}
