import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatBallAnnouncement } from '@/lib/announcement'
import { getWsUrl } from '@/lib/config'
import {
  applyCommentaryToBalls,
  computeBackoffDelay,
  mergeBallsNewestFirst,
  mergeChatMessages,
  useMatchSocket,
} from '@/lib/useMatchSocket'
import type { BallDto } from '@/lib/types'

function makeBall(overrides: Partial<BallDto> & { seq: number }): BallDto {
  return {
    matchId: 'demo',
    cycle: 1,
    innings: 1,
    over: 1,
    ball: 1,
    legal: true,
    batter: 'A. Rao',
    bowler: 'K. Sen',
    runs: 1,
    extras: 0,
    extraType: null,
    wicket: null,
    score: { runs: 1, wickets: 0, overs: '0.1', runRate: 6 },
    ts: '2026-12-24T10:00:00.000Z',
    ...overrides,
  }
}

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  url: string
  onopen: (() => void) | null = null
  onmessage: ((ev: { data: string }) => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  closed = false

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
  }

  open() {
    this.onopen?.()
  }

  emit(payload: unknown) {
    this.onmessage?.({ data: JSON.stringify(payload) })
  }

  close() {
    this.closed = true
    this.onclose?.()
  }
}

describe('socket helpers', () => {
  it('builds WebSocket URL using NEXT_PUBLIC_API_URL and since param', () => {
    expect(getWsUrl('demo', 120)).toBe('ws://localhost:4000/ws?matchId=demo&since=120')
  })

  it('computes exponential backoff with jitter capped at 30s', () => {
    expect(computeBackoffDelay(0, () => 0)).toBe(500)
    expect(computeBackoffDelay(1, () => 0)).toBe(1000)
    expect(computeBackoffDelay(2, () => 1)).toBe(2500)
    expect(computeBackoffDelay(20, () => 0)).toBe(30000)
  })

  it('merges balls newest-first and preserves existing commentary', () => {
    const b1 = makeBall({ seq: 1, commentary: 'Nice shot' })
    const b2 = makeBall({ seq: 2 })
    const merged = mergeBallsNewestFirst([b1], [makeBall({ seq: 1 }), b2])
    expect(merged.map((b) => b.seq)).toEqual([2, 1])
    expect(merged[1].commentary).toBe('Nice shot')
  })

  it('applies commentary to matching seq', () => {
    const updated = applyCommentaryToBalls([makeBall({ seq: 5 })], 5, 'Cracking cover drive!')
    expect(updated[0].commentary).toBe('Cracking cover drive!')
  })

  it('dedupes chat messages by id', () => {
    const msg = { id: 'c1', userId: 'u1', name: 'Fan', text: 'Go!', createdAt: '2026-12-24T10:00:00Z' }
    expect(mergeChatMessages([msg], msg)).toHaveLength(1)
  })

  it('announces only wickets, boundaries, and over ends', () => {
    expect(formatBallAnnouncement(makeBall({ seq: 1, runs: 0 }))).toBeNull()
    expect(formatBallAnnouncement(makeBall({ seq: 2, runs: 1 }))).toBeNull()
    expect(formatBallAnnouncement(makeBall({ seq: 3, runs: 4 }))).toContain('Four!')
    expect(formatBallAnnouncement(makeBall({ seq: 4, runs: 6 }))).toContain('Six!')
    expect(
      formatBallAnnouncement(makeBall({ seq: 5, wicket: 'bowled' })),
    ).toContain('Wicket!')
    expect(
      formatBallAnnouncement(makeBall({ seq: 6, runs: 0, legal: true, ball: 6, over: 1 })),
    ).toContain('End of over 1')
  })
})

describe('useMatchSocket', () => {
  const OriginalWebSocket = globalThis.WebSocket

  beforeEach(() => {
    vi.useFakeTimers()
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      value: true,
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.stubGlobal('WebSocket', OriginalWebSocket)
  })

  it('keeps lastSeq, drops duplicate seq, and reconnects with since=lastSeq', () => {
    const { result, unmount } = renderHook(() => useMatchSocket('demo'))
    expect(FakeWebSocket.instances).toHaveLength(1)
    expect(FakeWebSocket.instances[0].url).toBe('ws://localhost:4000/ws?matchId=demo&since=0')

    const ws1 = FakeWebSocket.instances[0]
    act(() => {
      ws1.open()
      ws1.emit({
        type: 'ball',
        ...makeBall({ seq: 10, runs: 1, score: { runs: 10, wickets: 0, overs: '1.4', runRate: 6 } }),
      })
      // Duplicate seq 10 must be dropped
      ws1.emit({
        type: 'ball',
        ...makeBall({ seq: 10, runs: 4, score: { runs: 99, wickets: 0, overs: '1.4', runRate: 50 } }),
      })
      ws1.emit({
        type: 'ball',
        ...makeBall({ seq: 11, runs: 4, score: { runs: 14, wickets: 0, overs: '1.5', runRate: 7.64 } }),
      })
      ws1.emit({
        type: 'commentary',
        seq: 11,
        text: 'Rao drives through cover for four.',
        source: 'llm',
      })
    })

    expect(result.current.connectionStatus).toBe('connected')
    expect(result.current.lastSeq).toBe(11)
    expect(result.current.balls).toHaveLength(2)
    expect(result.current.score).toEqual({ runs: 14, wickets: 0, overs: '1.5', runRate: 7.64 })
    expect(result.current.balls[0].commentary).toBe('Rao drives through cover for four.')
    expect(result.current.announcement).toContain('Four!')

    // Simulate drop -> reconnects with since=11
    act(() => {
      ws1.close()
    })
    expect(result.current.connectionStatus).toBe('reconnecting')

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(FakeWebSocket.instances).toHaveLength(2)
    expect(FakeWebSocket.instances[1].url).toBe('ws://localhost:4000/ws?matchId=demo&since=11')

    act(() => {
      FakeWebSocket.instances[1].open()
      FakeWebSocket.instances[1].emit({
        type: 'ball',
        ...makeBall({ seq: 12, runs: 2, score: { runs: 16, wickets: 0, overs: '2.0', runRate: 8 } }),
      })
    })
    expect(result.current.connectionStatus).toBe('connected')
    expect(result.current.lastSeq).toBe(12)
    expect(result.current.balls.map((b) => b.seq)).toEqual([12, 11, 10])

    unmount()
  })

  it('handles prediction_window, leaderboard, chat, and summary messages', () => {
    const { result, unmount } = renderHook(() => useMatchSocket('demo'))
    const ws = FakeWebSocket.instances[0]
    act(() => {
      ws.open()
      ws.emit({ type: 'prediction_window', openOvers: [{ innings: 1, over: 5 }] })
      ws.emit({
        type: 'leaderboard',
        leaderboard: [{ rank: 1, userId: 'u1', name: 'Priya', points: 20, exact: 2, near: 0 }],
      })
      ws.emit({
        type: 'chat',
        message: { id: 'm1', userId: 'u1', name: 'Priya', text: 'What a ball!', createdAt: '2026-12-24T10:00:00Z' },
      })
      ws.emit({
        type: 'summary',
        cycle: 1,
        innings: 1,
        text: 'Meteors finished strongly.',
        highlights: ['Top score: 62', 'Best bowling: 3/21', 'Biggest over: 19 runs'],
      })
    })

    expect(result.current.openOvers).toEqual([{ innings: 1, over: 5 }])
    expect(result.current.leaderboard?.[0].name).toBe('Priya')
    expect(result.current.chatMessages).toHaveLength(1)
    expect(result.current.summary?.highlights).toHaveLength(3)
    unmount()
  })
})
