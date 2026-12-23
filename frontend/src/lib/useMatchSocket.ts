'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatBallAnnouncement } from './announcement'
import { getWsUrl } from './config'
import type {
  BallDto,
  ChatMessageDto,
  LeaderboardEntry,
  OpenOverDto,
  ScoreDto,
  WsMessage,
} from './types'

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'offline'
export type SummaryMessage = Extract<WsMessage, { type: 'summary' }>

const MAX_RETAINED_BALLS = 200
const MAX_CHAT_MESSAGES = 100
const BASE_BACKOFF_MS = 500
const MAX_BACKOFF_MS = 30_000

export function computeBackoffDelay(
  attempt: number,
  randomFn: () => number = Math.random,
): number {
  const exp = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * Math.pow(2, Math.max(0, attempt)))
  const jitter = exp * 0.25 * randomFn()
  return Math.round(exp + jitter)
}

export function mergeBallsNewestFirst(existing: BallDto[], incoming: BallDto[]): BallDto[] {
  const bySeq = new Map<number, BallDto>()
  for (const b of existing) bySeq.set(b.seq, b)
  for (const b of incoming) {
    const prev = bySeq.get(b.seq)
    bySeq.set(b.seq, prev ? { ...prev, ...b, commentary: b.commentary ?? prev.commentary } : b)
  }
  return Array.from(bySeq.values())
    .sort((a, b) => b.seq - a.seq)
    .slice(0, MAX_RETAINED_BALLS)
}

export function applyCommentaryToBalls(
  existing: BallDto[],
  seq: number,
  text: string,
): BallDto[] {
  let changed = false
  const next = existing.map((b) => {
    if (b.seq !== seq) return b
    if (b.commentary === text) return b
    changed = true
    return { ...b, commentary: text }
  })
  return changed ? next : existing
}

export function mergeChatMessages(
  existing: ChatMessageDto[],
  incoming: ChatMessageDto,
): ChatMessageDto[] {
  if (existing.some((m) => m.id === incoming.id)) return existing
  const next = [...existing, incoming]
  return next.length > MAX_CHAT_MESSAGES ? next.slice(next.length - MAX_CHAT_MESSAGES) : next
}

export function useMatchSocket(matchId: string) {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting')
  const [lastSeq, setLastSeq] = useState(0)
  const [balls, setBalls] = useState<BallDto[]>([])
  const [score, setScore] = useState<ScoreDto | null>(null)
  const [openOvers, setOpenOvers] = useState<OpenOverDto[] | null>(null)
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[] | null>(null)
  const [chatMessages, setChatMessages] = useState<ChatMessageDto[]>([])
  const [summary, setSummary] = useState<SummaryMessage | null>(null)
  const [announcement, setAnnouncement] = useState('')

  const lastSeqRef = useRef(0)
  const seenSeqRef = useRef<Set<number>>(new Set())
  const pendingCommentaryRef = useRef<Map<number, string>>(new Map())
  const attemptRef = useRef(0)
  const socketRef = useRef<WebSocket | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const unmountedRef = useRef(false)
  const hasConnectedOnceRef = useRef(false)

  const seedBalls = useCallback((initialBalls: BallDto[], initialLastSeq?: number) => {
    let maxSeq = lastSeqRef.current
    for (const b of initialBalls) {
      seenSeqRef.current.add(b.seq)
      if (b.seq > maxSeq) maxSeq = b.seq
    }
    if (typeof initialLastSeq === 'number' && initialLastSeq > maxSeq) {
      maxSeq = initialLastSeq
    }
    if (maxSeq > lastSeqRef.current) {
      lastSeqRef.current = maxSeq
      setLastSeq(maxSeq)
    }
    if (initialBalls.length > 0) {
      const hydrated = initialBalls.map((b) => {
        const pending = pendingCommentaryRef.current.get(b.seq)
        return pending && !b.commentary ? { ...b, commentary: pending } : b
      })
      setBalls((prev) => mergeBallsNewestFirst(prev, hydrated))
      const newest = hydrated.reduce((acc, cur) => (cur.seq > acc.seq ? cur : acc))
      setScore((prev) => (prev && newest.seq < lastSeqRef.current ? prev : newest.score))
    }
  }, [])

  const addChatMessage = useCallback((msg: ChatMessageDto) => {
    setChatMessages((prev) => mergeChatMessages(prev, msg))
  }, [])

  const clearReconnectTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const connectRef = useRef<() => void>(() => {})

  useEffect(() => {
    unmountedRef.current = false

    const handleMessage = (raw: string) => {
      let msg: WsMessage
      try {
        msg = JSON.parse(raw) as WsMessage
      } catch {
        return
      }

      switch (msg.type) {
        case 'ball': {
          // Drop duplicate or already-seen sequence numbers.
          if (seenSeqRef.current.has(msg.seq)) return
          seenSeqRef.current.add(msg.seq)

          const { type: _type, ...ballData } = msg
          void _type
          const pendingComment = pendingCommentaryRef.current.get(ballData.seq)
          if (pendingComment !== undefined) {
            pendingCommentaryRef.current.delete(ballData.seq)
          }
          const ball: BallDto =
            pendingComment !== undefined && !ballData.commentary
              ? { ...ballData, commentary: pendingComment }
              : ballData

          if (ball.seq > lastSeqRef.current) {
            lastSeqRef.current = ball.seq
            setLastSeq(ball.seq)
            // Always trust the score directly from the newest ball message.
            setScore(ball.score)
          }

          setBalls((prev) => mergeBallsNewestFirst(prev, [ball]))

          const line = formatBallAnnouncement(ball)
          if (line) {
            setAnnouncement(line)
          }
          break
        }
        case 'commentary': {
          setBalls((prev) => {
            const exists = prev.some((b) => b.seq === msg.seq)
            if (!exists) {
              pendingCommentaryRef.current.set(msg.seq, msg.text)
              return prev
            }
            return applyCommentaryToBalls(prev, msg.seq, msg.text)
          })
          break
        }
        case 'chat': {
          setChatMessages((prev) => mergeChatMessages(prev, msg.message))
          break
        }
        case 'prediction_window': {
          setOpenOvers(msg.openOvers)
          break
        }
        case 'leaderboard': {
          setLeaderboard(msg.leaderboard)
          break
        }
        case 'summary': {
          setSummary(msg)
          setAnnouncement(`End of innings ${msg.innings} summary: ${msg.text}`)
          break
        }
      }
    }

    const scheduleReconnect = () => {
      if (unmountedRef.current) return
      clearReconnectTimer()

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setConnectionStatus('offline')
        return
      }

      setConnectionStatus('reconnecting')
      const delay = computeBackoffDelay(attemptRef.current)
      attemptRef.current += 1
      timerRef.current = setTimeout(() => {
        if (!unmountedRef.current) {
          connectRef.current()
        }
      }, delay)
    }

    const connect = () => {
      if (unmountedRef.current) return
      clearReconnectTimer()

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setConnectionStatus('offline')
        return
      }

      if (socketRef.current) {
        try {
          socketRef.current.onclose = null
          socketRef.current.onerror = null
          socketRef.current.onmessage = null
          socketRef.current.onopen = null
          socketRef.current.close()
        } catch {
          // Ignore close errors.
        }
        socketRef.current = null
      }

      setConnectionStatus(hasConnectedOnceRef.current ? 'reconnecting' : 'connecting')

      let ws: WebSocket
      try {
        ws = new WebSocket(getWsUrl(matchId, lastSeqRef.current))
      } catch {
        scheduleReconnect()
        return
      }

      socketRef.current = ws

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close()
          return
        }
        hasConnectedOnceRef.current = true
        attemptRef.current = 0
        setConnectionStatus('connected')
      }

      ws.onmessage = (event) => {
        if (unmountedRef.current) return
        if (typeof event.data === 'string') {
          handleMessage(event.data)
        }
      }

      ws.onerror = () => {
        // Close event will trigger reconnect scheduling.
      }

      ws.onclose = () => {
        if (unmountedRef.current) return
        if (socketRef.current === ws) {
          socketRef.current = null
        }
        scheduleReconnect()
      }
    }

    connectRef.current = connect
    connect()

    const handleOffline = () => {
      clearReconnectTimer()
      setConnectionStatus('offline')
    }

    const handleOnline = () => {
      attemptRef.current = 0
      connect()
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)

    return () => {
      unmountedRef.current = true
      clearReconnectTimer()
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      if (socketRef.current) {
        socketRef.current.onclose = null
        socketRef.current.onerror = null
        socketRef.current.onmessage = null
        socketRef.current.onopen = null
        socketRef.current.close()
        socketRef.current = null
      }
    }
  }, [matchId, clearReconnectTimer])

  const retryNow = useCallback(() => {
    attemptRef.current = 0
    connectRef.current()
  }, [])

  return {
    connectionStatus,
    lastSeq,
    balls,
    score,
    openOvers,
    leaderboard,
    chatMessages,
    summary,
    announcement,
    seedBalls,
    addChatMessage,
    retryNow,
  }
}
