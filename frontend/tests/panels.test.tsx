import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AskPanel } from '@/components/AskPanel'
import { ChatPanel } from '@/components/ChatPanel'
import { LeaderboardPanel } from '@/components/LeaderboardPanel'
import { PredictPanel } from '@/components/PredictPanel'
import type { UserDto } from '@/lib/types'

const fanUser: UserDto = { id: 'u1', email: 'fan@example.com', name: 'Priya', role: 'fan' }

describe('PredictPanel', () => {
  it('shows signed-out prompt when anonymous', () => {
    render(
      <PredictPanel
        matchId="demo"
        openOvers={[{ innings: 1, over: 5 }]}
        isLoading={false}
        error={null}
        user={null}
        token={null}
      />,
    )
    expect(screen.getByText(/Sign in to predict overs/i)).toBeInTheDocument()
  })

  it('shows locked state message on 409 LOCKED response', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ error: { code: 'LOCKED', message: 'Over locked' } }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    render(
      <PredictPanel
        matchId="demo"
        openOvers={[{ innings: 1, over: 5 }]}
        isLoading={false}
        error={null}
        user={fanUser}
        token="tok"
      />,
    )

    await user.click(screen.getByRole('button', { name: /Submit Prediction/i }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('locked')
    })
  })
})

describe('LeaderboardPanel', () => {
  it('renders empty state and populated rows', () => {
    const { rerender } = render(
      <LeaderboardPanel
        entries={[]}
        isLoading={false}
        error={null}
        currentUser={fanUser}
        onRefresh={() => {}}
      />,
    )
    expect(screen.getByText('No scores on the board yet')).toBeInTheDocument()

    rerender(
      <LeaderboardPanel
        entries={[{ rank: 1, userId: 'u1', name: 'Priya', points: 13, exact: 1, near: 1 }]}
        isLoading={false}
        error={null}
        currentUser={fanUser}
        onRefresh={() => {}}
      />,
    )
    expect(screen.getByText('Priya')).toBeInTheDocument()
    expect(screen.getByText('You')).toBeInTheDocument()
    expect(screen.getByText('13')).toBeInTheDocument()
  })

  it('renders live tournament points table inside the Table panel', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string) => {
        if (input.includes('/api/cricket/series/1836/standings')) {
          return new Response(
            JSON.stringify({
              configured: true,
              standings: [
                {
                  position: 1,
                  teamId: 52,
                  teamName: 'Perth Scorchers',
                  teamCode: 'PS',
                  teamImagePath: null,
                  played: 2,
                  won: 2,
                  lost: 0,
                  draw: 0,
                  noResult: 0,
                  points: 4,
                  netRunRate: 2.04,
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
                { id: 5, seasonId: 1836, name: 'Big Bash League', code: 'BBL', type: 'league', imagePath: null },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          )
        }
        return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }),
    )

    render(
      <LeaderboardPanel
        entries={[]}
        isLoading={false}
        error={null}
        currentUser={fanUser}
        onRefresh={() => {}}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('Perth Scorchers')).toBeInTheDocument()
    })
    expect(screen.getByText('+2.04')).toBeInTheDocument()
    expect(screen.getByText('Points Table')).toBeInTheDocument()
  })
})

describe('ChatPanel', () => {
  it('renders script tags as literal plain text (XSS safe)', () => {
    render(
      <ChatPanel
        matchId="demo"
        messages={[
          {
            id: 'c1',
            userId: 'u2',
            name: 'Bob',
            text: '<script>alert(1)</script>',
            createdAt: '2026-12-24T10:00:00Z',
          },
        ]}
        user={fanUser}
        token="tok"
        onMessageSent={() => {}}
      />,
    )
    expect(screen.getByText('<script>alert(1)</script>')).toBeInTheDocument()
  })

  it('shows moderation message on 422 and rate-limit message on 429', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ error: { code: 'MODERATION_BLOCKED', message: 'Abusive content blocked.' } }),
          { status: 422, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    const { rerender } = render(
      <ChatPanel
        matchId="demo"
        messages={[]}
        user={fanUser}
        token="tok"
        onMessageSent={() => {}}
      />,
    )

    await user.type(screen.getByLabelText('Message'), 'bad message')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Abusive content blocked.')
    })

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ error: { code: 'RATE_LIMITED', message: 'Slow down' } }),
          {
            status: 429,
            headers: { 'Content-Type': 'application/json', 'Retry-After': '7' },
          },
        ),
      ),
    )

    rerender(
      <ChatPanel
        matchId="demo"
        messages={[]}
        user={fanUser}
        token="tok"
        onMessageSent={() => {}}
      />,
    )
    await user.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('7s')
    })
  })
})

describe('AskPanel', () => {
  it('displays grounded refusal from API', async () => {
    const user = userEvent.setup()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ answer: 'I cannot tell that from this match data.' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    )

    render(<AskPanel matchId="demo" user={fanUser} token="tok" />)
    await user.type(screen.getByLabelText('Your Question'), 'What is the weather tomorrow?')
    await user.click(screen.getByRole('button', { name: 'Ask Match' }))

    await waitFor(() => {
      expect(screen.getByText('I cannot tell that from this match data.')).toBeInTheDocument()
    })
  })
})
