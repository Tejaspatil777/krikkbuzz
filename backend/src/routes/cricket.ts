import type { FastifyInstance } from 'fastify'
import { createCricketDataService } from '../services/cricket-data'

export function registerCricketRoutes(
  app: FastifyInstance,
  cricket = createCricketDataService(),
) {
  app.get('/api/cricket/live', async () => cricket.getLiveMatches())

  app.get('/api/cricket/results', async (req) => {
    const q = req.query as {
      leagueId?: string
      format?: string
      team?: string
      q?: string
      limit?: string
    }
    return cricket.getResults({
      leagueId: q.leagueId && /^\d+$/.test(q.leagueId) ? Number(q.leagueId) : undefined,
      format: q.format?.trim() || undefined,
      team: q.team?.trim() || undefined,
      q: q.q?.trim() || undefined,
      limit: q.limit && /^\d+$/.test(q.limit) ? Math.min(100, Number(q.limit)) : undefined,
    })
  })

  app.get('/api/cricket/upcoming', async (req) => {
    const q = req.query as {
      leagueId?: string
      format?: string
      window?: string
      limit?: string
    }
    return cricket.getUpcoming({
      leagueId: q.leagueId && /^\d+$/.test(q.leagueId) ? Number(q.leagueId) : undefined,
      format: q.format?.trim() || undefined,
      window: q.window?.trim() || undefined,
      limit: q.limit && /^\d+$/.test(q.limit) ? Math.min(100, Number(q.limit)) : undefined,
    })
  })

  app.get('/api/cricket/matches/:id', async (req, reply) => {
    const rawId = (req.params as { id: string }).id
    if (!/^\d+$/.test(rawId)) {
      return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'Invalid match id' } })
    }
    if (!cricket.isConfigured()) {
      return reply.code(503).send({
        error: {
          code: 'API_NOT_CONFIGURED',
          message: 'SPORTMONKS_API_KEY is not configured in backend/.env',
        },
      })
    }
    try {
      const detail = await cricket.getFixtureDetail(Number(rawId))
      if (!detail) {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Match not found' } })
      }
      return detail
    } catch (err) {
      return reply.code(502).send({
        error: {
          code: 'UPSTREAM_ERROR',
          message: err instanceof Error ? err.message : 'Unable to fetch match details',
        },
      })
    }
  })

  app.get('/api/cricket/series', async () => {
    if (!cricket.isConfigured()) {
      return { configured: false, series: [] }
    }
    try {
      return { configured: true, series: await cricket.getLeagues() }
    } catch (err) {
      return {
        configured: true,
        series: [],
        error: err instanceof Error ? err.message : 'Unable to load series',
      }
    }
  })

  app.get('/api/cricket/series/:seasonId/standings', async (req, reply) => {
    const rawId = (req.params as { seasonId: string }).seasonId
    if (!/^\d+$/.test(rawId)) {
      return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'Invalid season id' } })
    }
    if (!cricket.isConfigured()) {
      return { configured: false, standings: [] }
    }
    try {
      return { configured: true, standings: await cricket.getStandings(Number(rawId)) }
    } catch (err) {
      return {
        configured: true,
        standings: [],
        error: err instanceof Error ? err.message : 'Standings unavailable for this season',
      }
    }
  })

  app.get('/api/cricket/teams', async () => {
    if (!cricket.isConfigured()) {
      return { configured: false, teams: [] }
    }
    try {
      return { configured: true, teams: await cricket.getTeams() }
    } catch (err) {
      return {
        configured: true,
        teams: [],
        error: err instanceof Error ? err.message : 'Unable to load teams',
      }
    }
  })

  app.get('/api/cricket/teams/:teamId/squad', async (req, reply) => {
    const rawTeamId = (req.params as { teamId: string }).teamId
    const rawSeasonId = (req.query as { seasonId?: string }).seasonId
    if (!/^\d+$/.test(rawTeamId)) {
      return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'Invalid team id' } })
    }
    const seasonId = rawSeasonId && /^\d+$/.test(rawSeasonId) ? Number(rawSeasonId) : 1715
    if (!cricket.isConfigured()) {
      return { configured: false, seasonId, squad: [] }
    }
    try {
      return { configured: true, seasonId, squad: await cricket.getTeamSquad(Number(rawTeamId), seasonId) }
    } catch (err) {
      return {
        configured: true,
        seasonId,
        squad: [],
        error: err instanceof Error ? err.message : 'Squad unavailable for this team/season',
      }
    }
  })

  app.get('/api/cricket/players/:playerId', async (req, reply) => {
    const rawId = (req.params as { playerId: string }).playerId
    if (!/^\d+$/.test(rawId)) {
      return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'Invalid player id' } })
    }
    if (!cricket.isConfigured()) {
      return reply.code(503).send({
        error: {
          code: 'API_NOT_CONFIGURED',
          message: 'SPORTMONKS_API_KEY is not configured in backend/.env',
        },
      })
    }
    try {
      const player = await cricket.getPlayerProfile(Number(rawId))
      if (!player) {
        return reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Player not found' } })
      }
      return player
    } catch (err) {
      return reply.code(502).send({
        error: {
          code: 'UPSTREAM_ERROR',
          message: err instanceof Error ? err.message : 'Unable to fetch player profile',
        },
      })
    }
  })

  app.get('/api/cricket/rankings', async () => {
    if (!cricket.isConfigured()) {
      return { configured: false, rankings: [] }
    }
    try {
      return { configured: true, rankings: await cricket.getRankings() }
    } catch (err) {
      return {
        configured: true,
        rankings: [],
        error: err instanceof Error ? err.message : 'Unable to load rankings',
      }
    }
  })

  app.get('/api/cricket/player-rankings', async (req) => {
    const q = req.query as {
      teamId?: string
      seasonId?: string
      format?: string
      gender?: string
    }
    const teamId = q.teamId && /^\d+$/.test(q.teamId) ? Number(q.teamId) : 10
    const seasonId = q.seasonId && /^\d+$/.test(q.seasonId) ? Number(q.seasonId) : 1715
    const format = q.format?.trim() || 'T20I'
    const gender =
      q.gender === 'women' ? 'women' : q.gender === 'men' ? 'men' : undefined
    return cricket.getPlayerRankings(teamId, seasonId, format, gender)
  })

  app.get('/api/cricket/search', async (req) => {
    const q = (req.query as { q?: string }).q ?? ''
    try {
      return await cricket.search(q)
    } catch (err) {
      return {
        configured: cricket.isConfigured(),
        query: q,
        matches: [],
        teams: [],
        series: [],
        updatedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Search failed',
      }
    }
  })
}
