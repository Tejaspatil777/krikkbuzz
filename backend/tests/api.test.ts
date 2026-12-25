import { afterEach, describe, expect, it } from 'vitest'
import argon2 from 'argon2'
import { buildApp, getHub } from '../src/app'
import { createPglitePool } from '../src/db/pglite-pool'
import type { FastifyInstance } from 'fastify'
import type { Pool } from 'pg'

async function createTestServer() {
  const pool = createPglitePool()
  const app = buildApp({ pool, startSimulator: false, quiet: true })
  await app.ready()
  return { app, pool }
}

async function seedAdmin(pool: Pool, email = 'admin@test.local', password = 'AdminPassword123!') {
  const hash = await argon2.hash(password, { type: argon2.argon2id })
  await pool.query(
    `insert into users(id,email,name,password_hash,role) values($1,$2,'Test Admin',$3,'admin')`,
    [crypto.randomUUID(), email, hash],
  )
  return { email, password }
}

describe('backend contract & integration (real PostgreSQL via PGlite)', () => {
  let app: FastifyInstance | null = null
  let pool: Pool | null = null

  afterEach(async () => {
    if (app) {
      await app.close()
      app = null
    }
    if (pool) {
      await pool.end()
      pool = null
    }
  })

  it(
    'C-02 / C-03: auth signup, duplicate, role injection ignored, login, and simulate RBAC',
    async () => {
    ;({ app, pool } = await createTestServer())
    const admin = await seedAdmin(pool)

    // Signup with role=admin must still create fan
    const signupRes = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: 'Fan@Example.com', password: 'password123', name: 'Priya', role: 'admin' },
    })
    expect(signupRes.statusCode).toBe(200)
    const fanAuth = signupRes.json()
    expect(fanAuth.user.role).toBe('fan')
    expect(fanAuth.user.email).toBe('fan@example.com')

    // Duplicate email (case-insensitive) -> 409
    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: 'fan@example.com', password: 'password123', name: 'Priya 2' },
    })
    expect(dupRes.statusCode).toBe(409)

    // Wrong password & unknown email -> identical 401
    const wrongPass = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'fan@example.com', password: 'wrong' },
    })
    const unknownUser = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'nobody@example.com', password: 'wrong' },
    })
    expect(wrongPass.statusCode).toBe(401)
    expect(unknownUser.statusCode).toBe(401)
    expect(wrongPass.json()).toEqual(unknownUser.json())

    // Simulate RBAC: 401 no token, 403 fan, 200 admin
    expect(
      (await app.inject({ method: 'POST', url: '/api/matches/demo/simulate', payload: {} }))
        .statusCode,
    ).toBe(401)
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/matches/demo/simulate',
          headers: { authorization: `Bearer ${fanAuth.token}` },
          payload: { action: 'ball' },
        })
      ).statusCode,
    ).toBe(403)

    const adminLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: admin.email, password: admin.password },
    })
    expect(adminLogin.statusCode).toBe(200)
    const adminToken = adminLogin.json().token

    const simRes = await app.inject({
      method: 'POST',
      url: '/api/matches/demo/simulate',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {},
    })
    expect(simRes.statusCode).toBe(200)
    expect(simRes.json()).toEqual({ ok: true, seq: 1 })
  }, 15_000)

  it('C-04 / hub replay: balls?since returns strictly newer ascending balls and hub replays publishEvent balls', async () => {
    ;({ app, pool } = await createTestServer())
    const admin = await seedAdmin(pool)
    const adminToken = (
      await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: admin.email, password: admin.password },
      })
    ).json().token

    for (let i = 0; i < 4; i++) {
      await app.inject({
        method: 'POST',
        url: '/api/matches/demo/simulate',
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { action: 'ball' },
      })
    }

    // Omitted since -> empty list
    expect((await app.inject({ method: 'GET', url: '/api/matches/demo/balls' })).json()).toEqual({
      balls: [],
    })
    // Bad since -> 400
    expect(
      (await app.inject({ method: 'GET', url: '/api/matches/demo/balls?since=abc' })).statusCode,
    ).toBe(400)
    // Unknown match -> 404
    expect((await app.inject({ method: 'GET', url: '/api/matches/nope' })).statusCode).toBe(404)

    // since=1 -> [2, 3, 4]
    const ballsRes = await app.inject({
      method: 'GET',
      url: '/api/matches/demo/balls?since=1',
    })
    expect(ballsRes.json().balls.map((b: { seq: number }) => b.seq)).toEqual([2, 3, 4])

    // Hub replays balls emitted via publishEvent and attaches commentary
    const hub = getHub(app)!
    const replayed: Array<{ type: string; seq?: number; commentary?: string }> = []
    const detach = hub.join({ send: (d) => replayed.push(JSON.parse(d)) }, 2)
    detach()
    const replayedBalls = replayed.filter((m) => m.type === 'ball')
    expect(replayedBalls.map((b) => b.seq)).toEqual([3, 4])
    expect(replayedBalls[0].commentary).toBeTruthy()
  })

  it('M4: prediction window advances after first ball, parallel dupes return one 200 and one 409, leaderboard scores cleanly', async () => {
    ;({ app, pool } = await createTestServer())
    const admin = await seedAdmin(pool)
    const adminToken = (
      await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: { email: admin.email, password: admin.password },
      })
    ).json().token

    const fanToken = (
      await app.inject({
        method: 'POST',
        url: '/api/auth/signup',
        payload: { email: 'pred@example.com', password: 'password123', name: 'Asha' },
      })
    ).json().token

    // Before ball 1, over 1 is open
    const matchBefore = (await app.inject({ method: 'GET', url: '/api/matches/demo' })).json()
    expect(matchBefore.openOvers).toEqual([{ innings: 1, over: 1 }])

    // Parallel duplicate predictions: exactly one 200, one 409
    const [p1, p2] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/api/matches/demo/predictions',
        headers: { authorization: `Bearer ${fanToken}` },
        payload: { innings: 1, over: 1, bucket: '6-10' },
      }),
      app.inject({
        method: 'POST',
        url: '/api/matches/demo/predictions',
        headers: { authorization: `Bearer ${fanToken}` },
        payload: { innings: 1, over: 1, bucket: '11+' },
      }),
    ])
    expect([p1.statusCode, p2.statusCode].sort()).toEqual([200, 409])

    // First ball locks over 1 and opens over 2
    await app.inject({
      method: 'POST',
      url: '/api/matches/demo/simulate',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { action: 'ball' },
    })
    const matchAfterFirst = (await app.inject({ method: 'GET', url: '/api/matches/demo' })).json()
    expect(matchAfterFirst.openOvers).toEqual([{ innings: 1, over: 2 }])

    // Late prediction on locked over 1 -> 409 LOCKED
    const lateRes = await app.inject({
      method: 'POST',
      url: '/api/matches/demo/predictions',
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { innings: 1, over: 1, bucket: '0-5' },
    })
    expect(lateRes.statusCode).toBe(409)
    expect(lateRes.json().error.code).toBe('LOCKED')

    // Emit enough deliveries to complete over 1
    for (let i = 0; i < 12; i++) {
      const m = (await app.inject({ method: 'GET', url: '/api/matches/demo' })).json()
      if (m.score.overs.startsWith('1.')) break
      await app.inject({
        method: 'POST',
        url: '/api/matches/demo/simulate',
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { action: 'ball' },
      })
    }

    // Leaderboard works cleanly with SQL schema and contains Asha
    const lbRes = await app.inject({ method: 'GET', url: '/api/matches/demo/leaderboard' })
    expect(lbRes.statusCode).toBe(200)
    const lb = lbRes.json().leaderboard
    expect(lb).toHaveLength(1)
    expect(lb[0].name).toBe('Asha')
    expect([0, 3, 10]).toContain(lb[0].points)
  })

  it('C-06 / C-07: chat moderation (422), rate limit (429), and Ask grounded answers + refusal', async () => {
    ;({ app, pool } = await createTestServer())
    const fanToken = (
      await app.inject({
        method: 'POST',
        url: '/api/auth/signup',
        payload: { email: 'chat@example.com', password: 'password123', name: 'Kabir' },
      })
    ).json().token

    // Abusive message -> 422
    const blocked = await app.inject({
      method: 'POST',
      url: '/api/matches/demo/chat',
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { text: 'Please kill yourself' },
    })
    expect(blocked.statusCode).toBe(422)

    // Normal cricket slang accepted
    const okChat = await app.inject({
      method: 'POST',
      url: '/api/matches/demo/chat',
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { text: 'That bowler got destroyed!' },
    })
    expect(okChat.statusCode).toBe(200)

    // Send 4 more -> 200, 6th -> 429 with Retry-After
    for (let i = 0; i < 4; i++) {
      const r = await app.inject({
        method: 'POST',
        url: '/api/matches/demo/chat',
        headers: { authorization: `Bearer ${fanToken}` },
        payload: { text: `Cheer ${i}` },
      })
      expect(r.statusCode).toBe(200)
    }
    const limited = await app.inject({
      method: 'POST',
      url: '/api/matches/demo/chat',
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { text: 'Too fast' },
    })
    expect(limited.statusCode).toBe(429)
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1)

    // Ask grounded score + weather refusal
    const scoreAsk = await app.inject({
      method: 'POST',
      url: '/api/matches/demo/ask',
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { question: 'What is the current score?' },
    })
    expect(scoreAsk.statusCode).toBe(200)
    expect(scoreAsk.json().answer).toContain('Metro Meteors have 0 runs for 0 wickets')

    const weatherAsk = await app.inject({
      method: 'POST',
      url: '/api/matches/demo/ask',
      headers: { authorization: `Bearer ${fanToken}` },
      payload: { question: 'What is the weather tomorrow?' },
    })
    expect(weatherAsk.statusCode).toBe(200)
    expect(weatherAsk.json().answer).toContain('only answer questions from this match data')
  })

  it('Google auth: creates fan from verified Google token, rejects unverified/invalid, and reuses existing user', async () => {
    pool = createPglitePool()
    app = buildApp({
      pool,
      startSimulator: false,
      quiet: true,
      verifyGoogleIdToken: async (idToken) => {
        if (idToken === 'valid-google-token-123') {
          return { email: 'googlefan@example.com', name: 'Google Fan', emailVerified: true }
        }
        if (idToken === 'unverified-token-123') {
          return { email: 'unverified@example.com', name: 'Nope', emailVerified: false }
        }
        return null
      },
    })
    await app.ready()

    const bad = await app.inject({
      method: 'POST',
      url: '/api/auth/google',
      payload: { idToken: 'invalid-token-123' },
    })
    expect(bad.statusCode).toBe(401)

    const unverified = await app.inject({
      method: 'POST',
      url: '/api/auth/google',
      payload: { idToken: 'unverified-token-123' },
    })
    expect(unverified.statusCode).toBe(401)

    const first = await app.inject({
      method: 'POST',
      url: '/api/auth/google',
      payload: { idToken: 'valid-google-token-123' },
    })
    expect(first.statusCode).toBe(200)
    const firstBody = first.json()
    expect(firstBody.user.role).toBe('fan')
    expect(firstBody.user.email).toBe('googlefan@example.com')

    const second = await app.inject({
      method: 'POST',
      url: '/api/auth/google',
      payload: { idToken: 'valid-google-token-123' },
    })
    expect(second.statusCode).toBe(200)
    expect(second.json().user.id).toBe(firstBody.user.id)
  })
})
