import { describe, expect, it, vi } from 'vitest'
import {
  buildRealMatchFeed,
  createSportmonksService,
  mapSportmonksBall,
  mapSportmonksFixture,
  sortExternalMatches,
} from '../src/services/sportmonks'

describe('Sportmonks service', () => {
  it('returns configured=false when SPORTMONKS_API_KEY is missing', async () => {
    const svc = createSportmonksService({ getApiKey: () => undefined })
    const res = await svc.getLiveMatches()
    expect(res.configured).toBe(false)
    expect(res.matches).toEqual([])
  })

  it('maps fixture runs, flags India-related matches, and sorts live+India first', () => {
    const nonIndia = mapSportmonksFixture({
      id: 1,
      status: 'NS',
      live: false,
      league: { name: 'Big Bash League' },
      localteam: { id: 10, name: 'Sydney Sixers', code: 'SIX' },
      visitorteam: { id: 11, name: 'Perth Scorchers', code: 'SCO' },
      runs: [],
    })!
    const indiaLive = mapSportmonksFixture({
      id: 2,
      status: '2nd Innings',
      live: true,
      note: 'India need 24 runs off 18 balls',
      league: { name: 'International T20' },
      localteam: { id: 20, name: 'India', code: 'IND' },
      visitorteam: { id: 21, name: 'Australia', code: 'AUS' },
      runs: [
        { team_id: 21, inning: 1, score: 178, wickets: 6, overs: 20 },
        { team_id: 20, inning: 2, score: 155, wickets: 4, overs: 17 },
      ],
    })!

    expect(nonIndia.isIndiaRelated).toBe(false)
    expect(indiaLive.isIndiaRelated).toBe(true)
    expect(indiaLive.scores[1]).toEqual({
      teamId: 20,
      teamName: 'IND',
      inning: 2,
      score: 155,
      wickets: 4,
      overs: 17,
    })

    const sorted = sortExternalMatches([nonIndia, indiaLive])
    expect(sorted.map((m) => m.id)).toEqual([2, 1])
  })

  it('caches responses within TTL and never leaks api_token in errors', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          data: [
            {
              id: 99,
              live: true,
              league: { name: 'IPL' },
              localteam: { id: 1, name: 'Mumbai Indians', code: 'MI' },
              visitorteam: { id: 2, name: 'Chennai Super Kings', code: 'CSK' },
              runs: [],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    let now = 1000
    const svc = createSportmonksService({
      getApiKey: () => 'super-secret-token',
      fetchFn: fetchMock as unknown as typeof fetch,
      nowFn: () => now,
      cacheTtlMs: 30_000,
    })

    const first = await svc.getLiveMatches()
    now += 5_000
    const second = await svc.getLiveMatches()
    expect(first.configured).toBe(true)
    expect(second.matches[0].id).toBe(99)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    // Verify error sanitization never leaks the secret key
    svc.clearCache()
    const failingFetch = vi.fn(async () => {
      throw new Error('Request failed for api_token=super-secret-token')
    })
    const failSvc = createSportmonksService({
      getApiKey: () => 'super-secret-token',
      fetchFn: failingFetch as unknown as typeof fetch,
    })
    const failRes = await failSvc.getLiveMatches()
    expect(failRes.error).toBeDefined()
    expect(failRes.error).not.toContain('super-secret-token')
  })

  it('does not mark NS or Finished fixtures as in-play live', () => {
    const ns = mapSportmonksFixture({
      id: 10,
      status: 'NS',
      live: true,
      localteam: { id: 1, name: 'India', code: 'IND' },
      visitorteam: { id: 2, name: 'Sri Lanka', code: 'SL' },
    })!
    const finished = mapSportmonksFixture({
      id: 11,
      status: 'Finished',
      live: true,
      localteam: { id: 1, name: 'India', code: 'IND' },
      visitorteam: { id: 2, name: 'Sri Lanka', code: 'SL' },
    })!
    expect(ns.live).toBe(false)
    expect(finished.live).toBe(false)
  })

  it('maps real Sportmonks ball-by-ball deliveries (runs, wide, wicket) and batting order', () => {
    const wicket = mapSportmonksBall({
      ball: 1.3,
      scoreboard: 'S1',
      batsman: { fullname: 'Pathum Nissanka' },
      bowler: { fullname: 'Axar Patel' },
      score: { name: 'Catch Out (Sub)', runs: 0, is_wicket: true, out: true, ball: true },
    })!
    expect(wicket).toMatchObject({
      innings: 1,
      over: 2,
      ball: 3,
      legal: true,
      batter: 'Pathum Nissanka',
      bowler: 'Axar Patel',
      wicket: 'Catch Out (Sub)',
    })

    const wide = mapSportmonksBall({
      ball: 0.3,
      scoreboard: 'S2',
      batsman: { fullname: 'Vaibhav Sooryavanshi' },
      bowler: { fullname: 'Nuwan Thushara' },
      score: { name: '1 Wide', runs: 1, ball: false },
    })!
    expect(wide).toMatchObject({
      innings: 2,
      over: 1,
      ball: 3,
      legal: false,
      extraType: 'wide',
      extras: 1,
      runs: 0,
    })

    const feed = buildRealMatchFeed({
      id: 71110,
      status: 'Finished',
      localteam: { id: 10, name: 'India', code: 'IND' },
      visitorteam: { id: 39, name: 'Sri Lanka', code: 'SL' },
      note: 'India won by 5 wickets',
      balls: [
        {
          id: 2,
          team_id: 10,
          ball: 0.1,
          scoreboard: 'S2',
          batsman: { fullname: 'Naman Dhir' },
          bowler: { fullname: 'Nuwan Thushara' },
          score: { name: '4 Runs', runs: 4, ball: true },
        },
        {
          id: 1,
          team_id: 39,
          ball: 0.1,
          scoreboard: 'S1',
          batsman: { fullname: 'Pathum Nissanka' },
          bowler: { fullname: 'Arshdeep Singh' },
          score: { name: '1 Run', runs: 1, ball: true },
        },
      ],
    })!
    // Sri Lanka batted first in S1 -> must be teams[0]
    expect(feed.teams).toEqual(['Sri Lanka', 'India'])
    expect(feed.deliveries.map((d) => d.innings)).toEqual([1, 2])
  })

  it('returns null in liveOnly mode when no match is genuinely in play', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    const svc = createSportmonksService({
      getApiKey: () => 'test-key',
      fetchFn: fetchMock as unknown as typeof fetch,
    })
    const feed = await svc.getRealMatchFeed({ liveOnly: true })
    expect(feed).toBeNull()
    // Should only query /livescores and NEVER fall back to /fixtures
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('/livescores')
  })
})
