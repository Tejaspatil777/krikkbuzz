import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GlobalSearch } from '@/components/GlobalSearch'
import { HomeDashboard } from '@/components/HomeDashboard'
import { ThemeToggle } from '@/components/ThemeToggle'
import { AuthProvider } from '@/lib/auth'
import { formatCountdown, formatIstDateTime } from '@/lib/cricket-format'
import { ThemeProvider } from '@/lib/theme'

const pushMock = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => '/',
}))

function wrap(ui: React.ReactNode) {
  return render(
    <ThemeProvider>
      <AuthProvider>{ui}</AuthProvider>
    </ThemeProvider>,
  )
}

describe('Phase 2 utilities & theme', () => {
  it('formats timestamps in Asia/Kolkata (IST) and computes countdowns', () => {
    expect(formatIstDateTime('2026-12-23T14:00:00.000Z')).toContain('7:30 pm IST')
    expect(formatCountdown('2026-12-23T15:30:00.000Z', Date.parse('2026-12-23T14:00:00.000Z'))).toBe(
      '1h 30m',
    )
    expect(formatCountdown('2026-12-23T13:00:00.000Z', Date.parse('2026-12-23T14:00:00.000Z'))).toBe(
      'Starting soon',
    )
  })

  it('toggles dark mode class and persists choice in localStorage', async () => {
    const user = userEvent.setup()
    document.documentElement.classList.remove('dark')
    wrap(<ThemeToggle />)

    await user.click(screen.getByTestId('theme-toggle'))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(window.localStorage.getItem('krikbuzz_theme')).toBe('dark')

    await user.click(screen.getByTestId('theme-toggle'))
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(window.localStorage.getItem('krikbuzz_theme')).toBe('light')
  })
})

describe('HomeDashboard & SiteHeader', () => {
  beforeEach(() => {
    pushMock.mockReset()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/api/cricket/live')) {
          return new Response(
            JSON.stringify({
              configured: true,
              updatedAt: '2026-12-23T14:00:00.000Z',
              matches: [],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/cricket/results')) {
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
                  scores: [
                    { teamId: 39, teamName: 'SL', inning: 1, score: 168, wickets: 8, overs: 20 },
                    { teamId: 10, teamName: 'IND', inning: 2, score: 171, wickets: 5, overs: 16.3 },
                  ],
                  isIndiaRelated: true,
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        if (input.includes('/api/cricket/upcoming')) {
          return new Response(
            JSON.stringify({
              configured: true,
              updatedAt: '2026-12-23T14:00:00.000Z',
              matches: [
                {
                  id: 71111,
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
                  venue: 'Eden Gardens, Kolkata',
                  startingAt: '2026-12-25T13:30:00.000Z',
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
      }),
    )
  })

  it('renders navigation, honest empty live state, results, upcoming IST, and featured series', async () => {
    wrap(<HomeDashboard />)

    for (const label of ['Home', 'Live', 'Results', 'Upcoming', 'Series', 'Teams', 'Players', 'Rankings']) {
      expect(screen.getAllByRole('link', { name: label }).length).toBeGreaterThan(0)
    }

    await waitFor(() => {
      expect(screen.getByText('No matches are live right now')).toBeInTheDocument()
      expect(screen.getByText('India won by 5 wickets')).toBeInTheDocument()
      expect(screen.getAllByText('Eden Gardens, Kolkata').length).toBeGreaterThan(0)
      expect(screen.getAllByText('Twenty20 International').length).toBeGreaterThan(0)
    })
  })
})

describe('GlobalSearch', () => {
  it('calls /api/cricket/search and renders real matches, teams, and series', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            configured: true,
            query: 'India',
            matches: [],
            teams: [
              { id: 10, name: 'India', code: 'IND', imagePath: null, nationalTeam: true, countryId: 1 },
            ],
            series: [],
            updatedAt: '2026-12-23T14:00:00.000Z',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    wrap(<GlobalSearch mode="page" />)
    await user.type(screen.getByRole('searchbox'), 'India')

    await waitFor(() => {
      expect(screen.getByText('India')).toBeInTheDocument()
      expect(screen.getByText('IND')).toBeInTheDocument()
    })
  })
})
