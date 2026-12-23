import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PlayerProfileView } from '@/components/PlayerProfileView'
import { PlayersView } from '@/components/PlayersView'
import { TeamDetailView } from '@/components/TeamDetailView'
import { TeamsView } from '@/components/TeamsView'

describe('Phase 6 Teams, Squads & Player Profiles', () => {
  it('renders TeamsView and filters International vs Leagues', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            configured: true,
            teams: [
              { id: 10, name: 'India', code: 'IND', imagePath: null, nationalTeam: true, countryId: 1 },
              { id: 47, name: 'Adelaide Strikers', code: 'STR', imagePath: null, nationalTeam: false, countryId: 2 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    render(<TeamsView />)
    await waitFor(() => {
      expect(screen.getByText('India')).toBeInTheDocument()
      expect(screen.getByText('Adelaide Strikers')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'International' }))
    expect(screen.getByText('India')).toBeInTheDocument()
    expect(screen.queryByText('Adelaide Strikers')).not.toBeInTheDocument()
  })

  it('renders TeamDetailView squad grouped by role', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/squad')) {
          return new Response(
            JSON.stringify({
              configured: true,
              seasonId: 1715,
              squad: [
                { id: 4880, name: 'Arshdeep Singh', imagePath: null, position: 'Bowler', battingStyle: 'left-hand-bat', bowlingStyle: 'left-arm-fast-medium', dateOfBirth: '1999-02-05' },
                { id: 3338, name: 'Abhishek Sharma', imagePath: null, position: 'Allrounder', battingStyle: 'left-hand-bat', bowlingStyle: 'slow-left-arm-orthodox', dateOfBirth: '2000-09-04' },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/series')) {
          return new Response(
            JSON.stringify({ configured: true, series: [{ id: 3, seasonId: 1715, name: 'Twenty20 International', code: 'T20I', type: 'phase', imagePath: null }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        return new Response(
          JSON.stringify({ configured: true, teams: [{ id: 10, name: 'India', code: 'IND', imagePath: null, nationalTeam: true, countryId: 1 }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )

    render(<TeamDetailView teamId="10" />)
    await waitFor(() => {
      expect(screen.getByText('Bowlers (1)')).toBeInTheDocument()
      expect(screen.getByText('All-rounders (1)')).toBeInTheDocument()
      expect(screen.getByText('Arshdeep Singh')).toBeInTheDocument()
    })
  })

  it('renders PlayerProfileView bio and aggregated career stats', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            id: 4880,
            name: 'Arshdeep Singh',
            firstName: 'Arshdeep',
            lastName: 'Singh',
            imagePath: null,
            country: 'India',
            dateOfBirth: '1999-02-05',
            position: 'Bowler',
            battingStyle: 'left-hand-bat',
            bowlingStyle: 'left-arm-fast-medium',
            currentTeams: [{ id: 10, name: 'India', code: 'IND', imagePath: null }],
            career: [
              {
                type: 'T20I',
                seasonId: 1715,
                batting: { matches: 50, innings: 15, runs: 80, ballsFaced: 75, highest: 22, average: 8, strikeRate: 106.7, hundreds: 0, fifties: 0, fours: 6, sixes: 3, notOuts: 5 },
                bowling: { matches: 50, innings: 50, overs: 180, wickets: 78, runs: 1450, average: 18.6, econRate: 8.05, fiveWickets: 0 },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    render(<PlayerProfileView playerId="4880" />)
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Arshdeep Singh' })).toBeInTheDocument()
      expect(screen.getByText('78')).toBeInTheDocument()
      expect(screen.getByText('Bowling Career (Sportmonks verified)')).toBeInTheDocument()
    })
  })

  it('toggles between men and women players inside PlayersView', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/api/cricket/rankings')) {
          return new Response(
            JSON.stringify({
              configured: true,
              rankings: [
                {
                  type: 'T20I',
                  gender: 'women',
                  updatedAt: null,
                  teams: [{ position: 3, teamId: 78, name: 'India W', code: 'IND-W', imagePath: null, points: 9000, rating: 258 }],
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/cricket/teams/78/squad')) {
          return new Response(
            JSON.stringify({
              configured: true,
              seasonId: 1715,
              squad: [
                { id: 465, name: 'Harmanpreet Kaur', imagePath: null, position: 'Allrounder', battingStyle: 'right-hand-bat', bowlingStyle: 'right-arm-offbreak', dateOfBirth: '1989-03-08' },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/cricket/teams/10/squad')) {
          return new Response(
            JSON.stringify({
              configured: true,
              seasonId: 1715,
              squad: [
                { id: 4880, name: 'Arshdeep Singh', imagePath: null, position: 'Bowler', battingStyle: 'left-hand-bat', bowlingStyle: 'left-arm-fast-medium', dateOfBirth: '1999-02-05' },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/cricket/series')) {
          return new Response(JSON.stringify({ configured: true, series: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }
        return new Response(
          JSON.stringify({
            configured: true,
            teams: [{ id: 10, name: 'India', code: 'IND', imagePath: null, nationalTeam: true, countryId: 1 }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )

    render(<PlayersView />)
    await waitFor(() => {
      expect(screen.getByText('Arshdeep Singh')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'women' }))
    await waitFor(() => {
      expect(screen.getByText('Harmanpreet Kaur')).toBeInTheDocument()
    })
    expect(screen.getByRole('link', { name: /Harmanpreet Kaur/i })).toHaveAttribute(
      'href',
      '/player?id=465',
    )
  })

  it("shows women's teams in TeamsView and filters by Women's Teams", async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/api/cricket/rankings')) {
          return new Response(
            JSON.stringify({
              configured: true,
              rankings: [
                {
                  type: 'T20I',
                  gender: 'women',
                  updatedAt: null,
                  teams: [
                    { position: 3, teamId: 78, name: 'India W', code: 'IND-W', imagePath: null, points: 9000, rating: 258 },
                  ],
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        return new Response(
          JSON.stringify({
            configured: true,
            teams: [
              { id: 10, name: 'India', code: 'IND', imagePath: null, nationalTeam: true, countryId: 1 },
              { id: 47, name: 'Adelaide Strikers', code: 'STR', imagePath: null, nationalTeam: false, countryId: 2 },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )

    render(<TeamsView />)
    await waitFor(() => {
      expect(screen.getByText('India')).toBeInTheDocument()
      expect(screen.getByText('India W')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: "Women's Teams" }))
    expect(screen.getByText('India W')).toBeInTheDocument()
    expect(screen.queryByText('Adelaide Strikers')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /India W/i })).toHaveAttribute('href', '/team?id=78')
  })
})
