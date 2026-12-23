export type Ball = { type: string; seq?: number; [key: string]: unknown }
export type Client = { send(data: string): void }

export function createHub(limit = 500) {
  const buffer: Ball[] = []
  const recentChat: Ball[] = []
  const clients = new Set<Client>()

  function recordBall(ball: Ball) {
    buffer.push(ball)
    if (buffer.length > limit) {
      buffer.shift()
    }
  }

  return {
    publish(ball: Ball) {
      if (ball.type === 'ball') {
        recordBall(ball)
      }
      const payload = JSON.stringify(ball)
      for (const c of clients) c.send(payload)
    },
    // No await in here, so no ball can arrive between replay and joining.
    join(client: Client, since?: number) {
      if (since !== undefined) {
        for (const b of buffer) {
          if (b.type === 'ball' && (b.seq ?? 0) > since) {
            client.send(JSON.stringify(b))
          }
        }
      }
      for (const message of recentChat) {
        client.send(JSON.stringify(message))
      }
      clients.add(client)
      return () => {
        clients.delete(client)
      }
    },
    publishEvent(event: Ball) {
      if (event.type === 'ball') {
        recordBall(event)
      } else if (event.type === 'commentary' && typeof event.seq === 'number' && typeof event.text === 'string') {
        const target = buffer.find((b) => b.type === 'ball' && b.seq === event.seq)
        if (target) {
          target.commentary = event.text
        }
      } else if (event.type === 'chat') {
        recentChat.push(event)
        if (recentChat.length > 50) recentChat.shift()
      }
      const payload = JSON.stringify(event)
      for (const c of clients) c.send(payload)
    },
    replay(since: number) {
      return buffer.filter((b) => b.type === 'ball' && (b.seq ?? 0) > since)
    },
    seed(balls: Ball[]) {
      buffer.length = 0
      buffer.push(...balls.slice(-limit))
    },
    seedChat(messages: Ball[]) {
      recentChat.length = 0
      recentChat.push(...messages.slice(-50))
    },
    clientCount() {
      return clients.size
    },
  }
}
