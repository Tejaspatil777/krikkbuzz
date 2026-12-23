import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RankingsView } from '@/components/RankingsView'
import { SeriesView } from '@/components/SeriesView'

describe('Phase 7 Series & Rankings', () => {
  it('renders SeriesView points table and switches to Results/Upcoming', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/standings')) {
          return new Response(
            JSON.stringify({
              configured: true,
              standings: [
                {
                  position: 1,
                  teamId: 10,
                  teamName: 'India',
                  teamCode: 'IND',
                  teamImagePath: null,
                  played: 5,
                  won: 4,
                  lost: 1,
                  draw: 0,
                  noResult: 0,
                  points: 8,
                  netRunRate: 1.45,
                  recentForm: ['W', 'W'],
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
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
        return new Response(
          JSON.stringify({ configured: true, updatedAt: '2026-12-23T14:00:00Z', matches: [] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        )
      }),
    )

    render(<SeriesView />)
    await waitFor(() => {
      expect(screen.getByText('India')).toBeInTheDocument()
      expect(screen.getByText('+1.45')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('tab', { name: /Results/i }))
    expect(screen.getByText('No completed results found for this series.')).toBeInTheDocument()
  })

  it('renders RankingsView with Men/Women & format toggles and honest empty state', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            configured: true,
            rankings: [
              {
                type: 'T20I',
                gender: 'men',
                updatedAt: '2026-12-23T14:00:00Z',
                teams: [
                  {
                    position: 1,
                    teamId: 10,
                    name: 'India',
                    code: 'IND',
                    imagePath: null,
                    points: 12000,
                    rating: 270,
                  },
                ],
              },
              { type: 'TEST', gender: 'women', updatedAt: null, teams: [] },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    render(<RankingsView />)
    await waitFor(() => {
      expect(screen.getByText('India')).toBeInTheDocument()
      expect(screen.getByText('270')).toBeInTheDocument()
    })

    await user.click(screen.getByRole('button', { name: 'women' }))
    await user.click(screen.getByRole('button', { name: 'TEST' }))
    expect(screen.getByText(/No women’s TEST rankings published/i)).toBeInTheDocument()
  })
})
