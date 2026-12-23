import { describe, expect, it, vi } from 'vitest'
import {
  createCricketDataService,
  mapFixtureDetail,
  mapFixtureSummary,
} from '../src/services/cricket-data'
import { buildApp } from '../src/app'

describe('cricket-data service (Phase 1)', () => {
  it('maps fixture summary with honest live flag and toss/PoM metadata', () => {
    const summary = mapFixtureSummary({
      id: 71110,
      league_id: 3,
      season_id: 1715,
      type: 'T20I',
      status: 'Finished',
      live: true,
      note: 'India won by 5 wickets',
      starting_at: '2026-12-22T13:30:00.000000Z',
      league: { name: 'Twenty20 International', code: 'T20I' },
      localteam: { id: 10, name: 'India', code: 'IND' },
      visitorteam: { id: 39, name: 'Sri Lanka', code: 'SL' },
      tosswon: { name: 'India' },
      elected: 'bowling',
      manofmatch: { fullname: 'Axar Patel' },
      runs: [
        { team_id: 39, inning: 1, score: 168, wickets: 8, overs: 20 },
        { team_id: 10, inning: 2, score: 171, wickets: 5, overs: 16.3 },
      ],
    })!
    expect(summary.live).toBe(false)
    expect(summary.isIndiaRelated).toBe(true)
    expect(summary.tossWinner).toBe('India')
    expect(summary.manOfMatch).toBe('Axar Patel')
    expect(summary.scores).toHaveLength(2)
  })

  it('maps fixture detail scorecard (batting, bowling, lineup, extras, balls)', () => {
    const detail = mapFixtureDetail(
      {
        id: 71110,
        status: 'Finished',
        localteam: { id: 10, name: 'India', code: 'IND' },
        visitorteam: { id: 39, name: 'Sri Lanka', code: 'SL' },
        batting: [
          {
            sort: 1,
            team_id: 39,
            scoreboard: 'S1',
            player_id: 6403,
            score: 1,
            ball: 5,
            four_x: 0,
            six_x: 0,
            rate: 20,
            wicket_id: 55,
            bowling_player_id: 815,
            fow_score: 9,
            fow_balls: 1.3,
            batsman: { id: 6403, fullname: 'Pathum Nissanka' },
          },
        ],
        bowling: [
          {
            sort: 1,
            team_id: 10,
            scoreboard: 'S1',
            player_id: 815,
            overs: 4,
            medians: 0,
            runs: 22,
            wickets: 2,
            wide: 1,
            noball: 0,
            rate: 5.5,
            bowler: { id: 815, fullname: 'Axar Patel' },
          },
        ],
        scoreboards: [
          { scoreboard: 'S1', team_id: 39, type: 'extra', bye: 2, leg_bye: 1, wide: 0, noball_runs: 0 },
          { scoreboard: 'S1', team_id: 39, type: 'total', total: 168, wickets: 8, overs: 20 },
        ],
        lineup: [
          {
            id: 815,
            fullname: 'Axar Patel',
            position: { name: 'Allrounder' },
            lineup: { team_id: 10, captain: false, wicketkeeper: false, substitution: false },
          },
        ],
        balls: [
          {
            id: 1,
            team_id: 39,
            ball: 1.3,
            scoreboard: 'S1',
            batsman: { fullname: 'Pathum Nissanka' },
            bowler: { fullname: 'Axar Patel' },
            score: { id: 55, name: 'Catch Out', runs: 0, is_wicket: true, out: true, ball: true },
          },
        ],
      },
      '2026-12-23T13:00:00.000Z',
    )!

    expect(detail.batting[0]).toMatchObject({
      name: 'Pathum Nissanka',
      runs: 1,
      balls: 5,
      fowScore: 9,
      isOut: true,
    })
    expect(detail.bowling[0]).toMatchObject({
      name: 'Axar Patel',
      wickets: 2,
      economy: 5.5,
      wides: 1,
    })
    expect(detail.lineup[0].name).toBe('Axar Patel')
    expect(detail.hasCommentary).toBe(true)
    expect(detail.balls[0].wicket).toBe('Catch Out')
  })

  it('returns unconfigured cleanly when SPORTMONKS_API_KEY is absent', async () => {
    const svc = createCricketDataService({ getApiKey: () => '' })
    expect((await svc.getLiveMatches()).configured).toBe(false)
    expect((await svc.getResults()).configured).toBe(false)
    expect((await svc.getUpcoming()).configured).toBe(false)
    expect(await svc.getLeagues()).toEqual([])
  })

  it('caches repeated requests and redacts api_token on errors', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ data: [{ id: 3, name: 'T20I', season_id: 1715 }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const svc = createCricketDataService({
      getApiKey: () => 'secret-sm-key',
      fetchFn: fetchMock as unknown as typeof fetch,
    })
    await svc.getLeagues()
    await svc.getLeagues()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const badSvc = createCricketDataService({
      getApiKey: () => 'secret-sm-key',
      fetchFn: vi.fn(async () => {
        throw new Error('Failed with secret-sm-key')
      }) as unknown as typeof fetch,
    })
    const res = await badSvc.getLiveMatches()
    expect(res.error).not.toContain('secret-sm-key')
  })

  it('validates route params on /api/cricket/* endpoints', async () => {
    const app = buildApp({ quiet: true })
    expect((await app.inject({ method: 'GET', url: '/api/cricket/matches/abc' })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/api/cricket/players/xyz' })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/api/cricket/series/bad/standings' })).statusCode).toBe(400)
    await app.close()
  })

  it('ranks women players from country records when season squad is unavailable and deduplicates Test rows', async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      const s = String(url)
      if (s.includes('/team-rankings')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                type: 'T20I',
                gender: 'women',
                team: [{ id: 78, name: 'India W', code: 'IND-W', ranking: { position: 3, rating: 258, points: 9000 } }],
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (s.includes('/countries')) {
        return new Response(JSON.stringify({ data: [{ id: 153732, name: 'India' }] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (s.includes('/players?filter[country_id]=153732')) {
        return new Response(
          JSON.stringify({
            data: [
              { id: 100, fullname: 'Male Player', gender: 'm', image_path: 'https://cdn.example/100.png' },
              { id: 465, fullname: 'Harmanpreet Kaur', gender: 'f', image_path: 'https://cdn.example/465.png', position: { name: 'Allrounder' } },
              { id: 466, fullname: 'Smriti Mandhana', gender: 'f', image_path: 'https://cdn.example/466.png', position: { name: 'Batsman' } },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (s.includes('/players/465?')) {
        return new Response(
          JSON.stringify({
            data: {
              id: 465,
              fullname: 'Harmanpreet Kaur',
              position: { name: 'Allrounder' },
              career: [
                {
                  type: 'Test/5day',
                  season_id: 1517,
                  batting: { matches: 1, innings: 2, runs_scored: 80, balls_faced: 120, not_outs: 0, fifties: 1, hundreds: 0 },
                  bowling: { matches: 1, overs: 10, wickets: 2, runs: 35, five_wickets: 0 },
                },
                {
                  type: 'Test',
                  season_id: 1517,
                  batting: { matches: 1, innings: 2, runs_scored: 80, balls_faced: 120, not_outs: 0, fifties: 1, hundreds: 0 },
                  bowling: { matches: 1, overs: 10, wickets: 2, runs: 35, five_wickets: 0 },
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (s.includes('/players/466?')) {
        return new Response(
          JSON.stringify({
            data: {
              id: 466,
              fullname: 'Smriti Mandhana',
              position: { name: 'Batsman' },
              career: [
                {
                  type: 'Test',
                  season_id: 1517,
                  batting: { matches: 1, innings: 2, runs_scored: 149, balls_faced: 200, not_outs: 0, fifties: 0, hundreds: 1 },
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }
      throw new Error(`Unexpected URL: ${s}`)
    })

    const svc = createCricketDataService({
      getApiKey: () => 'test-key',
      fetchFn: fetchMock as unknown as typeof fetch,
    })

    const res = await svc.getPlayerRankings(78, 1715, 'Test', 'women')
    expect(res.gender).toBe('women')
    expect(res.teamName).toBe('India W')
    expect(res.batting.map((p) => p.name)).toEqual(['Smriti Mandhana', 'Harmanpreet Kaur'])
    // Verify Test/5day + Test for season 1517 were NOT double-counted
    expect(res.batting[1].runs).toBe(80)
    expect(res.batting[1].matches).toBe(1)
    expect(res.bowling.map((p) => p.name)).toEqual(['Harmanpreet Kaur'])
    expect(res.allRounders.map((p) => p.name)).toEqual(['Harmanpreet Kaur'])
    expect(res.batting.some((p) => p.name === 'Male Player')).toBe(false)
  })

  it('filters results and upcoming fixtures by IPL format using league metadata', async () => {
    const fixtures = [
      {
        id: 1,
        league_id: 1,
        season_id: 999,
        type: 'T20',
        status: 'Finished',
        starting_at: '2026-05-01T14:00:00Z',
        league: { name: 'Indian Premier League', code: 'IPL' },
        localteam: { id: 2, name: 'Mumbai Indians', code: 'MI' },
        visitorteam: { id: 3, name: 'Chennai Super Kings', code: 'CSK' },
        runs: [],
      },
      {
        id: 2,
        league_id: 5,
        season_id: 1836,
        type: 'T20',
        status: 'Finished',
        starting_at: '2026-12-20T08:00:00Z',
        league: { name: 'Big Bash League', code: 'BBL' },
        localteam: { id: 52, name: 'Perth Scorchers', code: 'PS' },
        visitorteam: { id: 47, name: 'Adelaide Strikers', code: 'AS' },
        runs: [],
      },
      {
        id: 3,
        league_id: 1,
        season_id: 999,
        type: 'T20',
        status: 'NS',
        starting_at: '2027-04-10T14:00:00Z',
        league: { name: 'Indian Premier League', code: 'IPL' },
        localteam: { id: 4, name: 'Royal Challengers', code: 'RCB' },
        visitorteam: { id: 5, name: 'Kolkata Knight Riders', code: 'KKR' },
        runs: [],
      },
    ]

    const svc = createCricketDataService({
      getApiKey: () => 'test-key',
      fetchFn: vi.fn(async () =>
        new Response(JSON.stringify({ data: fixtures }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ) as unknown as typeof fetch,
    })

    const iplResults = await svc.getResults({ format: 'IPL' })
    expect(iplResults.matches.map((m) => m.id)).toEqual([1])

    const iplUpcoming = await svc.getUpcoming({ format: 'IPL' })
    expect(iplUpcoming.matches.map((m) => m.id)).toEqual([3])
  })
})
