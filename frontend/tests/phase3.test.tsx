import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MatchDetailView } from '@/components/MatchDetailView'
import { AuthProvider } from '@/lib/auth'
import { ThemeProvider } from '@/lib/theme'

function wrap(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <AuthProvider>{ui}</AuthProvider>
    </ThemeProvider>,
  )
}

describe('Phase 3 MatchDetailView', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: 71110,
            leagueId: 3,
            seasonId: 1715,
            league: 'Twenty20 International',
            leagueCode: 'T20I',
            leagueImagePath: null,
            type: 'T20I',
            round: null,
            status: 'Finished',
            note: 'India won by 5 wickets',
            live: false,
            venue: 'Wankhede Stadium, Mumbai',
            startingAt: '2026-12-22T13:30:00.000Z',
            localTeam: { id: 10, name: 'India', code: 'IND', imagePath: null },
            visitorTeam: { id: 39, name: 'Sri Lanka', code: 'SL', imagePath: null },
            winnerTeamId: 10,
            tossWinner: 'India',
            tossDecision: 'bowling',
            manOfMatch: 'Axar Patel',
            scores: [
              { teamId: 39, teamName: 'SL', inning: 1, score: 168, wickets: 8, overs: 20 },
              { teamId: 10, teamName: 'IND', inning: 2, score: 171, wickets: 5, overs: 16.3 },
            ],
            isIndiaRelated: true,
            batting: [
              {
                playerId: 6403,
                name: 'Pathum Nissanka',
                imagePath: null,
                teamId: 39,
                scoreboard: 'S1',
                runs: 1,
                balls: 5,
                fours: 0,
                sixes: 0,
                strikeRate: 20,
                dismissal: 'c Sub b Axar Patel',
                isOut: true,
                fowScore: 9,
                fowBalls: 1.3,
                sort: 1,
              },
              {
                playerId: 53075,
                name: 'Naman Dhir',
                imagePath: null,
                teamId: 10,
                scoreboard: 'S2',
                runs: 42,
                balls: 24,
                fours: 5,
                sixes: 2,
                strikeRate: 175,
                dismissal: 'not out',
                isOut: false,
                fowScore: null,
                fowBalls: null,
                sort: 1,
              },
            ],
            bowling: [
              {
                playerId: 815,
                name: 'Axar Patel',
                imagePath: null,
                teamId: 10,
                scoreboard: 'S1',
                overs: 4,
                maidens: 0,
                runs: 22,
                wickets: 2,
                economy: 5.5,
                wides: 1,
                noballs: 0,
                sort: 1,
              },
            ],
            scoreboards: [
              {
                scoreboard: 'S1',
                teamId: 39,
                teamName: 'Sri Lanka',
                type: 'extra',
                total: 0,
                wickets: 0,
                overs: 0,
                wide: 0,
                noballRuns: 0,
                bye: 2,
                legBye: 1,
                penalty: 0,
              },
              {
                scoreboard: 'S1',
                teamId: 39,
                teamName: 'Sri Lanka',
                type: 'total',
                total: 168,
                wickets: 8,
                overs: 20,
                wide: 0,
                noballRuns: 0,
                bye: 0,
                legBye: 0,
                penalty: 0,
              },
              {
                scoreboard: 'S2',
                teamId: 10,
                teamName: 'India',
                type: 'total',
                total: 171,
                wickets: 5,
                overs: 16.3,
                wide: 0,
                noballRuns: 0,
                bye: 0,
                legBye: 0,
                penalty: 0,
              },
            ],
            lineup: [
              {
                id: 815,
                teamId: 10,
                name: 'Axar Patel',
                imagePath: null,
                position: 'Allrounder',
                battingStyle: 'left-hand-bat',
                bowlingStyle: 'slow-left-arm-orthodox',
                isCaptain: true,
                isWicketkeeper: false,
                isSubstitute: false,
              },
            ],
            balls: [
              {
                id: 1,
                innings: 1,
                scoreboard: 'S1',
                over: 2,
                ball: 3,
                legal: true,
                teamId: 39,
                teamCode: 'SL',
                batter: 'Pathum Nissanka',
                bowler: 'Axar Patel',
                runs: 0,
                extras: 0,
                extraType: null,
                wicket: 'Catch Out',
                text: 'Axar Patel to Pathum Nissanka — WICKET! Catch Out.',
                updatedAt: null,
              },
            ],
            hasCommentary: true,
            updatedAt: '2026-12-23T14:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )
  })

  it('renders match header, batting/bowling tables, extras, FoW, innings switch, Playing XI, and compact commentary', async () => {
    const user = userEvent.setup()
    wrap(<MatchDetailView matchId="71110" />)

    await waitFor(() => {
      expect(screen.getByText('India won by 5 wickets')).toBeInTheDocument()
    })

    expect(screen.getByText('Wankhede Stadium, Mumbai')).toBeInTheDocument()
    expect(screen.getByText('Pathum Nissanka')).toBeInTheDocument()
    expect(screen.getByText('9-1')).toBeInTheDocument()
    expect(screen.getByText(/Axar Patel to Pathum Nissanka/i)).toBeInTheDocument()

    // Switch to Innings 2
    await user.click(screen.getByRole('tab', { name: /India · Inn 2/i }))
    expect(screen.getByText('Naman Dhir')).toBeInTheDocument()

    // Switch to Playing XI tab
    await user.click(screen.getByRole('button', { name: /Playing XI/i }))
    expect(screen.getByText('C')).toBeInTheDocument()
  })
})
