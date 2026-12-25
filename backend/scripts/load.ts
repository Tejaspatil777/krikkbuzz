/**
 * L-01 Load Test: opens 50 concurrent WebSocket clients against /ws?matchId=demo
 * and verifies 0 missing balls and < 1,000 ms arrival spread.
 *
 * Usage: npx tsx scripts/load.ts https://your-live-url
 */
import WebSocket from 'ws'

const baseUrl = (process.argv[2] ?? 'http://localhost:4000').replace(/\/+$/, '')
const wsUrl = baseUrl.replace(/^http/, 'ws') + '/ws?matchId=demo'
const clientCount = Number(process.argv[3] ?? 50)
const durationMs = Number(process.argv[4] ?? 60_000)

const seen = new Map<number, number[]>()
const sockets: WebSocket[] = []

for (let i = 0; i < clientCount; i++) {
  const ws = new WebSocket(wsUrl)
  ws.on('message', (raw) => {
    const msg = JSON.parse(String(raw)) as { type?: string; seq?: number }
    if (msg.type === 'ball' && typeof msg.seq === 'number') {
      const list = seen.get(msg.seq) ?? []
      list.push(Date.now())
      seen.set(msg.seq, list)
    }
  })
  sockets.push(ws)
}

setTimeout(() => {
  for (const ws of sockets) ws.close()
  const rows = [...seen.values()].slice(1, -1)
  const missing = rows.filter((t) => t.length !== clientCount).length
  const worstSpreadMs =
    rows.length === 0 ? Infinity : Math.max(...rows.map((t) => Math.max(...t) - Math.min(...t)))

  console.log({ url: wsUrl, clients: clientCount, balls: rows.length, missing, worstSpreadMs })
  process.exit(rows.length > 0 && missing === 0 && worstSpreadMs < 1000 ? 0 : 1)
}, durationMs)
