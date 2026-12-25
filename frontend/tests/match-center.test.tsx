import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MatchCenter } from '@/components/MatchCenter'
import { AuthProvider } from '@/lib/auth'
import { ThemeProvider } from '@/lib/theme'

class NoopWebSocket {
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  constructor() {}
  close() {}
}

describe('MatchCenter', () => {
  beforeEach(() => {
    vi.stubGlobal('WebSocket', NoopWebSocket)
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/balls')) {
          return new Response(
            JSON.stringify({
              balls: [
                {
                  seq: 7,
                  matchId: 'demo',
                  cycle: 1,
                  innings: 1,
                  over: 1,
                  ball: 2,
                  legal: true,
                  batter: 'A. Rao',
                  bowler: 'K. Sen',
                  runs: 4,
                  extras: 0,
                  extraType: null,
                  wicket: null,
                  score: { runs: 47, wickets: 1, overs: '4.2', runRate: 10.85 },
                  commentary: 'Rao drives Sen for four.',
                  ts: '2026-12-24T10:00:00.000Z',
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/cricket/matches/')) {
          return new Response(
            JSON.stringify({
              id: 999,
              leagueId: 3,
              seasonId: 1715,
              league: 'Twenty20 International',
              leagueCode: 'T20I',
              leagueImagePath: null,
              type: 'T20I',
              round: null,
              status: '1st Innings',
              note: null,
              live: true,
              venue: null,
              startingAt: '2026-12-24T10:00:00.000Z',
              localTeam: { id: 10, name: 'India', code: 'IND', imagePath: null },
              visitorTeam: { id: 39, name: 'Sri Lanka', code: 'SL', imagePath: null },
              winnerTeamId: null,
              tossWinner: null,
              tossDecision: null,
              manOfMatch: null,
              scores: [],
              isIndiaRelated: true,
              batting: [],
              bowling: [],
              scoreboards: [],
              lineup: [],
              balls: [],
              hasCommentary: false,
              updatedAt: '2026-12-24T10:00:00.000Z',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/cricket/teams/')) {
          return new Response(JSON.stringify({ configured: true, seasonId: 1715, squad: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (input.includes('/api/cricket/live')) {
          return new Response(
            JSON.stringify({
              configured: true,
              updatedAt: '2026-12-24T10:00:00.000Z',
              matches: [
                {
                  id: 999,
                  leagueId: 3,
                  seasonId: 1715,
                  league: 'Twenty20 International',
                  leagueCode: 'T20I',
                  leagueImagePath: null,
                  type: 'T20I',
                  round: null,
                  status: '1st Innings',
                  note: null,
                  live: true,
                  venue: null,
                  startingAt: '2026-12-24T10:00:00.000Z',
                  localTeam: { id: 10, name: 'India', code: 'IND', imagePath: null },
                  visitorTeam: { id: 39, name: 'Sri Lanka', code: 'SL', imagePath: null },
                  winnerTeamId: null,
                  tossWinner: null,
                  tossDecision: null,
                  manOfMatch: null,
                  scores: [],
                  isIndiaRelated: true,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (
          input.includes('/api/cricket/upcoming') ||
          input.includes('/api/cricket/results')
        ) {
          return new Response(
            JSON.stringify({
              configured: true,
              updatedAt: '2026-12-24T10:00:00.000Z',
              matches: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/live-scores')) {
          return new Response(
            JSON.stringify({
              configured: false,
              source: 'none',
              updatedAt: '2026-12-24T10:00:00.000Z',
              matches: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/leaderboard')) {
          return new Response(JSON.stringify({ leaderboard: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response(
          JSON.stringify({
            match: {
              id: 'demo',
              teams: ['METEORS', 'COMETS'],
              status: 'live',
              cycle: 1,
              innings: 1,
              target: null,
              score: { runs: 47, wickets: 1, overs: '4.2', runRate: 10.85 },
              lastSeq: 7,
            },
            score: { runs: 47, wickets: 1, overs: '4.2', runRate: 10.85 },
            openOvers: [{ innings: 1, over: 5 }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )
  })

  it('renders sticky scoreboard from API score and all 5 bottom tabs', async () => {
    render(
      <ThemeProvider>
        <AuthProvider>
          <MatchCenter matchId="demo" />
        </AuthProvider>
      </ThemeProvider>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('scoreboard-score')).toHaveTextContent('47/1')
    })
    expect(screen.getByTestId('scoreboard-overs')).toHaveTextContent('(4.2)')
    expect(screen.getByTestId('scoreboard-rr')).toHaveTextContent('RR 10.85')

    for (const label of ['Live', 'Predict', 'Table', 'Chat', 'Ask']) {
      expect(screen.getAllByRole('tab', { name: label }).length).toBeGreaterThan(0)
    }

    // Anonymous users must NOT see admin simulate controls
    expect(screen.queryByTestId('admin-simulate-controls')).not.toBeInTheDocument()
  })

  it('hides admin Simulate control for fans and shows it only for admins', async () => {
    window.localStorage.setItem(
      'krikbuzz_auth',
      JSON.stringify({
        token: 'tok-fan',
        user: { id: 'u1', email: 'fan@example.com', name: 'Fan User', role: 'fan' },
      }),
    )
    const { unmount } = render(
      <ThemeProvider>
        <AuthProvider>
          <MatchCenter matchId="demo" />
        </AuthProvider>
      </ThemeProvider>,
    )
    await waitFor(() => expect(screen.getByTestId('scoreboard-score')).toHaveTextContent('47/1'))
    expect(screen.queryByTestId('admin-simulate-controls')).not.toBeInTheDocument()
    unmount()

    window.localStorage.setItem(
      'krikbuzz_auth',
      JSON.stringify({
        token: 'tok-admin',
        user: { id: 'u2', email: 'admin@example.com', name: 'Admin User', role: 'admin' },
      }),
    )
    render(
      <ThemeProvider>
        <AuthProvider>
          <MatchCenter matchId="demo" />
        </AuthProvider>
      </ThemeProvider>,
    )
    await waitFor(() => {
      expect(screen.getByTestId('admin-simulate-controls')).toBeInTheDocument()
    })
  })

  it('keeps always-live demo match active with clear badge when no real match is live', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/api/cricket/')) {
          return new Response(
            JSON.stringify({ configured: true, updatedAt: '2026-12-24T10:00:00.000Z', matches: [] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/matches/demo/balls')) {
          return new Response(JSON.stringify({ balls: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (input.includes('/api/matches/demo/leaderboard')) {
          return new Response(JSON.stringify({ leaderboard: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        if (input.includes('/api/matches/demo')) {
          return new Response(
            JSON.stringify({
              match: {
                id: 'demo',
                teams: ['Metro Meteors', 'Coastal Comets'],
                status: 'live',
                cycle: 1,
                innings: 1,
                lastSeq: 0,
                score: { runs: 0, wickets: 0, overs: '0.0', runRate: 0 },
              },
              score: { runs: 0, wickets: 0, overs: '0.0', runRate: 0 },
              openOvers: [{ innings: 1, over: 1, status: 'OPEN' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        return new Response(JSON.stringify({ configured: true, source: 'none', matches: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }),
    )

    render(
      <ThemeProvider>
        <AuthProvider>
          <MatchCenter matchId="demo" />
        </AuthProvider>
      </ThemeProvider>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('scoreboard-status-badge')).toHaveTextContent('Live')
    })
    expect(screen.getByText('Always-Live Demo Match')).toBeInTheDocument()
    expect(screen.getByTestId('scoreboard-score')).toHaveTextContent('0/0')
  })
})
