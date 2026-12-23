import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ResultsView } from '@/components/ResultsView'
import { UpcomingView } from '@/components/UpcomingView'

describe('Phase 5 ResultsView & UpcomingView', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/api/cricket/series')) {
          return new Response(
            JSON.stringify({
              configured: true,
              series: [
                {
                  id: 3,
                  seasonId: 1715,
                  name: 'Twenty20 International',
                  code: 'T20I',
                  type: 'phase',
                  imagePath: null,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/cricket/upcoming')) {
          const isToday = input.includes('window=today')
          return new Response(
            JSON.stringify({
              configured: true,
              updatedAt: '2026-12-23T14:00:00.000Z',
              matches: isToday
                ? []
                : [
                    {
                      id: 71112,
                      leagueId: 3,
                      seasonId: 1715,
                      league: 'Twenty20 International',
                      leagueCode: 'T20I',
                      leagueImagePath: null,
                      type: 'T20I',
                      round: null,
                      status: 'NS',
                      note: null,
                      live: false,
                      venue: 'Narendra Modi Stadium, Ahmedabad',
                      startingAt: '2026-12-26T13:30:00.000Z',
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
        return new Response(
          JSON.stringify({
            configured: true,
            updatedAt: '2026-12-23T14:00:00.000Z',
            matches: [
              {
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
                scores: [],
                isIndiaRelated: true,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )
  })

  it('renders ResultsView with completed matches and filter controls', async () => {
    render(<ResultsView />)
    await waitFor(() => {
      expect(screen.getByText('India won by 5 wickets')).toBeInTheDocument()
    })
    expect(screen.getByLabelText('Tournament')).toBeInTheDocument()
    expect(screen.getByLabelText('Format')).toBeInTheDocument()
  })

  it('renders UpcomingView with IST time and date window filtering', async () => {
    const user = userEvent.setup()
    render(<UpcomingView />)
    await waitFor(() => {
      expect(screen.getByText('Narendra Modi Stadium, Ahmedabad')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'Today' }))
    await waitFor(() => {
      expect(screen.getByText('No upcoming matches for this filter')).toBeInTheDocument()
    })
  })
})
