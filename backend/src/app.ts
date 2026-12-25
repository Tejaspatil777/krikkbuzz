import Fastify, { type FastifyRequest } from 'fastify'
import cors from '@fastify/cors'
import { Pool } from 'pg'
import argon2 from 'argon2'
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'
import { readFile } from 'node:fs/promises'
import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { createHub } from './realtime/hub'
import { createPglitePool } from './db/pglite-pool'
import { createSportmonksService, type RealMatchFeed } from './services/sportmonks'
import { createLlmAdapter, hashBallFacts, templateCommentary } from './llm/adapter'
import { isSmtpConfigured, sendOtpEmail, type OtpEmailSender } from './services/mailer'
import { registerCricketRoutes } from './routes/cricket'
import { bucketOf, overs, runRate } from './domain/rules'
import type {
  BallDto,
  LiveExternalMatchesResponse,
  OpenOverDto,
  Role,
  UserDto,
} from './contract'

const secret = () =>
  new TextEncoder().encode(
    process.env.JWT_SECRET ?? 'local-dev-secret-change-this-before-deploying-123456',
  )

const emailSchema = z.string().trim().email().max(254)
const signupSchema = z.object({
  email: emailSchema,
  password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(80),
})
const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
  })
  .strict()
const googleAuthSchema = z.object({ idToken: z.string().min(10).max(4096) }).strict()
const otpRequestSchema = z.object({ email: emailSchema }).strict()
const otpVerifySchema = z
  .object({
    email: emailSchema,
    otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
    newPassword: z.string().min(8).max(128).optional(),
  })
  .strict()
const OTP_EXPIRES_MINUTES = 10
const OTP_MAX_ATTEMPTS = 5
const hashOtpCode = (email: string, otp: string) =>
  createHash('sha256')
    .update(`${process.env.JWT_SECRET ?? 'local-dev-secret-change-this-before-deploying-123456'}:${email.toLowerCase()}:${otp}`)
    .digest('hex')
const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export type VerifiedGoogleProfile = { email: string; name: string; emailVerified: boolean }
const predictionSchema = z
  .object({
    innings: z.union([z.literal(1), z.literal(2)]),
    over: z.number().int().min(1).max(20),
    bucket: z.enum(['0-5', '6-10', '11+']),
  })
  .strict()
const chatSchema = z.object({ text: z.string().trim().min(1).max(280) }).strict()
const askSchema = z.object({ question: z.string().trim().min(1).max(500) }).strict()
const simSchema = z.object({ action: z.enum(['ball', 'pause', 'resume']).optional() }).strict()

type User = UserDto & { passwordHash: string }
type MatchState = {
  cycle: number
  innings: 1 | 2
  runs: number
  wickets: number
  legal: number
  lastSeq: number
  target: number | null
  status: 'live' | 'completed'
  teams: [string, string]
}

const DEFAULT_TEAMS: [string, string] = ['Metro Meteors', 'Coastal Comets']
const PLAYERS: [string[], string[]] = [
  ['A. Rao', 'N. Iyer', 'S. Khan', 'V. Patel', 'R. Das', 'M. Shah', 'K. Nair', 'P. Roy', 'D. Sen', 'T. Gill', 'J. Bose'],
  ['K. Sen', 'A. Menon', 'R. Verma', 'S. Dutta', 'I. Ali', 'B. Joshi', 'C. Rao', 'H. Das', 'L. Kumar', 'F. Sheikh', 'G. Paul'],
]

function seededRoll(cycle: number, seq: number) {
  let x = Math.imul(cycle ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(seq, 0xc2b2ae35)
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

function buildInningsSummary(rows: BallDto[], teamName: string, totalRuns: number, totalWickets: number, totalLegal: number) {
  const batterRuns = new Map<string, number>()
  const bowlerWickets = new Map<string, number>()
  const bowlerRuns = new Map<string, number>()
  const overRuns = new Map<number, number>()

  for (const b of rows) {
    batterRuns.set(b.batter, (batterRuns.get(b.batter) ?? 0) + b.runs)
    bowlerRuns.set(b.bowler, (bowlerRuns.get(b.bowler) ?? 0) + b.runs + b.extras)
    if (b.wicket) bowlerWickets.set(b.bowler, (bowlerWickets.get(b.bowler) ?? 0) + 1)
    overRuns.set(b.over, (overRuns.get(b.over) ?? 0) + b.runs + b.extras)
  }

  const topBatter = [...batterRuns.entries()].sort((a, b) => b[1] - a[1])[0]
  const bestBowler = [...bowlerWickets.entries()].sort(
    (a, b) => b[1] - a[1] || (bowlerRuns.get(a[0]) ?? 0) - (bowlerRuns.get(b[0]) ?? 0),
  )[0]
  const biggestOver = [...overRuns.entries()].sort((a, b) => b[1] - a[1])[0]

  const highlights: string[] = [
    topBatter ? `Top score: ${topBatter[0]} (${topBatter[1]} runs)` : 'Top score: No runs recorded',
    bestBowler
      ? `Best bowling: ${bestBowler[0]} (${bestBowler[1]}/${bowlerRuns.get(bestBowler[0]) ?? 0})`
      : 'Best bowling: No wickets taken',
    biggestOver ? `Biggest over: Over ${biggestOver[0]} (${biggestOver[1]} runs)` : 'Biggest over: 0 runs',
  ]
  const text = `${teamName} finished on ${totalRuns}/${totalWickets} in ${overs(totalLegal)} overs (RR ${runRate(totalRuns, totalLegal).toFixed(2)}).`
  return { text, highlights }
}

const appHubs = new WeakMap<object, ReturnType<typeof createHub>>()
export const getHub = (app: object) => appHubs.get(app)

export function buildApp(
  options: {
    pool?: Pool
    startSimulator?: boolean
    quiet?: boolean
    verifyGoogleIdToken?: (idToken: string) => Promise<VerifiedGoogleProfile | null>
    sendOtpEmail?: OtpEmailSender
    getExternalMatches?: () => Promise<LiveExternalMatchesResponse>
  } = {},
) {
  const sportmonks = createSportmonksService()
  const llm = createLlmAdapter()
  const app = Fastify({ bodyLimit: 4096, logger: options.quiet ? false : true })
  let poolInstance: Pool | null = options.pool ?? null
  const ownsPool = !options.pool
  function getPool(): Pool {
    if (!poolInstance) {
      const usePglite = process.env.USE_PGLITE === 'true' || !process.env.DATABASE_URL
      poolInstance = usePglite
        ? createPglitePool(process.env.PGLITE_DIR || resolve(process.cwd(), '.pglite'))
        : new Pool({ connectionString: process.env.DATABASE_URL })
    }
    return poolInstance
  }
  const pool = new Proxy({} as Pool, {
    get(_target, prop) {
      const target = getPool()
      const value = Reflect.get(target, prop)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
  const hub = createHub(20_000)
  appHubs.set(app, hub)

  const matches = new Map<string, MatchState>([
    [
      'demo',
      {
        cycle: 1,
        innings: 1,
        runs: 0,
        wickets: 0,
        legal: 0,
        lastSeq: 0,
        target: null,
        status: 'live',
        teams: DEFAULT_TEAMS,
      },
    ],
  ])
  const balls = new Map<string, BallDto[]>()
  const open = new Map<string, { runs: number; started: boolean }>()
  const paused = new Map<string, number>()
  const failures = new Map<string, number[]>()
  const asks = new Map<string, number[]>()
  const chatRate = new Map<string, number[]>()
  const otpRequestRate = new Map<string, number[]>()

  let seq = 0
  let timer: NodeJS.Timeout | undefined
  let livePollTimer: NodeJS.Timeout | undefined
  let pruneTimer: NodeJS.Timeout | undefined
  let dbReady = false
  let realFeed: RealMatchFeed | null = null
  let realIndex = 0
  const realLiveMode =
    options.startSimulator === true && Boolean(process.env.SPORTMONKS_API_KEY?.trim())

  app.register(cors, {
    origin: process.env.CORS_ORIGIN?.split(',').map((x) => x.trim()).filter(Boolean) ?? true,
    credentials: true,
  })

  const webRoot = resolve(process.cwd(), '../frontend/out')
  if (existsSync(webRoot)) {
    app.register(fastifyStatic, { root: webRoot, prefix: '/', wildcard: false })
  }

  app.setErrorHandler((error, _req, reply) => {
    if ((error as { validation?: unknown }).validation) {
      return reply.code(400).send({ error: { code: 'BAD_REQUEST', message: 'Invalid request' } })
    }
    app.log.error(error)
    return reply
      .code(500)
      .send({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } })
  })

  const fail = (
    reply: { code: (n: number) => { send: (v: unknown) => unknown } },
    status: number,
    code: string,
    message: string,
  ) => reply.code(status).send({ error: { code, message } })

  async function auth(req: FastifyRequest, roles?: Role[]) {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) return null
    try {
      const { payload } = await jwtVerify(header.slice(7), secret())
      const id = String(payload.sub ?? '')
      const result = await pool.query(
        'select id,email,name,role,password_hash from users where id=$1',
        [id],
      )
      const row = result.rows[0]
      if (!row || (roles && !roles.includes(row.role))) return null
      return {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role as Role,
        passwordHash: row.password_hash,
      } as User
    } catch {
      return null
    }
  }

  async function tokenFor(user: User) {
    return new SignJWT({ role: user.role })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(secret())
  }

  function current(matchId: string) {
    return matches.get(matchId)
  }

  function dto(id: string, s: MatchState) {
    return {
      id,
      teams: s.teams,
      status: s.status,
      cycle: s.cycle,
      innings: s.innings,
      target: s.target,
      score: {
        runs: s.runs,
        wickets: s.wickets,
        overs: overs(s.legal),
        runRate: runRate(s.runs, s.legal),
      },
      lastSeq: s.lastSeq,
    }
  }

  function getOpenOvers(id: string, s: MatchState): OpenOverDto[] {
    const curOver = s.legal >= 120 ? 20 : Math.floor(s.legal / 6) + 1
    const started = open.get(`${id}:${s.cycle}:${s.innings}:${curOver}`)?.started ?? false
    if (!started && s.legal < 120) {
      return [{ innings: s.innings, over: curOver }]
    }
    if (curOver < 20) {
      return [{ innings: s.innings, over: curOver + 1 }]
    }
    if (s.innings === 1) {
      return [{ innings: 2, over: 1 }]
    }
    return []
  }

  async function leaderboard(matchId: string, scope: 'cycle' | 'all' = 'cycle') {
    const r =
      scope === 'all'
        ? await pool.query(
            `select
               u.id as user_id,
               u.name,
               coalesce(sum(p.points), 0)::int as points,
               count(*) filter (where p.points = 10)::int as exact,
               count(*) filter (where p.points = 3)::int as near,
               min(p.created_at) as first_at
             from predictions p
             join users u on u.id = p.user_id
             where p.match_id = $1
               and p.points is not null
             group by u.id, u.name
             order by points desc, exact desc, first_at asc`,
            [matchId],
          )
        : await pool.query(
            `select
               u.id as user_id,
               u.name,
               coalesce(sum(p.points), 0)::int as points,
               count(*) filter (where p.points = 10)::int as exact,
               count(*) filter (where p.points = 3)::int as near,
               min(p.created_at) as first_at
             from predictions p
             join users u on u.id = p.user_id
             where p.match_id = $1
               and p.cycle = (select cycle from matches where id = $1)
               and p.points is not null
             group by u.id, u.name
             order by points desc, exact desc, first_at asc`,
            [matchId],
          )
    return r.rows.map((x, i) => ({
      rank: i + 1,
      userId: x.user_id,
      name: x.name,
      points: x.points,
      exact: x.exact,
      near: x.near,
    }))
  }

  const announceLeaderboard = async (id: string) =>
    hub.publishEvent({ type: 'leaderboard', leaderboard: await leaderboard(id) })

  app.get('/api/health', async () => ({ status: 'ok' }))

  app.get('/api/live-scores', async () =>
    options.getExternalMatches ? options.getExternalMatches() : sportmonks.getLiveMatches(),
  )

  registerCricketRoutes(app)

  app.post('/api/auth/signup', async (req, reply) => {
    const parsed = signupSchema.safeParse(req.body)
    if (!parsed.success) return fail(reply, 400, 'BAD_REQUEST', 'Invalid signup details')
    const email = parsed.data.email.toLowerCase()
    const exists = await pool.query('select 1 from users where lower(email)=$1', [email])
    if (exists.rowCount) return fail(reply, 409, 'EMAIL_EXISTS', 'Email is already registered')
    const id = crypto.randomUUID()
    const hash = await argon2.hash(parsed.data.password, { type: argon2.argon2id })
    try {
      await pool.query(
        'insert into users(id,email,name,password_hash,role) values($1,$2,$3,$4,$5)',
        [id, email, parsed.data.name, hash, 'fan'],
      )
    } catch (e) {
      if ((e as { code?: string }).code === '23505') {
        return fail(reply, 409, 'EMAIL_EXISTS', 'Email is already registered')
      }
      throw e
    }
    const user: User = { id, email, name: parsed.data.name, role: 'fan', passwordHash: hash }
    return { token: await tokenFor(user), user: { id, email, name: user.name, role: user.role } }
  })

  app.post('/api/auth/login', async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body)
    if (!parsed.success) return fail(reply, 400, 'BAD_REQUEST', 'Invalid login details')
    const key = `${req.ip}:${parsed.data.email.toLowerCase()}`
    const now = Date.now()
    const recent = (failures.get(key) ?? []).filter((t) => now - t < 60000)
    if (recent.length >= 10) {
      reply.header('Retry-After', '60')
      return fail(reply, 429, 'RATE_LIMITED', 'Too many login attempts')
    }
    const r = await pool.query(
      'select id,email,name,password_hash,role from users where lower(email)=$1',
      [parsed.data.email.toLowerCase()],
    )
    const row = r.rows[0]
    if (!row || !(await argon2.verify(row.password_hash, parsed.data.password))) {
      recent.push(now)
      failures.set(key, recent)
      return fail(reply, 401, 'INVALID_CREDENTIALS', 'Email or password is incorrect')
    }
    failures.delete(key)
    const user: User = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role as Role,
      passwordHash: row.password_hash,
    }
    return {
      token: await tokenFor(user),
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    }
  })

  app.post('/api/auth/google', async (req, reply) => {
    const parsed = googleAuthSchema.safeParse(req.body)
    if (!parsed.success) return fail(reply, 400, 'BAD_REQUEST', 'Missing Google ID token')

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
    if (!options.verifyGoogleIdToken && !clientId) {
      return fail(
        reply,
        503,
        'GOOGLE_AUTH_NOT_CONFIGURED',
        'Google sign-in is not configured on the server yet. Set GOOGLE_CLIENT_ID in backend/.env.',
      )
    }

    let profile: VerifiedGoogleProfile | null = null
    try {
      if (options.verifyGoogleIdToken) {
        profile = await options.verifyGoogleIdToken(parsed.data.idToken)
      } else {
        const { payload } = await jwtVerify(parsed.data.idToken, GOOGLE_JWKS, {
          issuer: ['https://accounts.google.com', 'accounts.google.com'],
          audience: clientId,
        })
        const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
        const name =
          typeof payload.name === 'string' && payload.name.trim()
            ? payload.name.trim().slice(0, 80)
            : email.split('@')[0] || 'Fan'
        profile = email
          ? { email, name, emailVerified: payload.email_verified === true }
          : null
      }
    } catch {
      return fail(reply, 401, 'INVALID_GOOGLE_TOKEN', 'Google sign-in token is invalid or expired')
    }

    if (!profile || !profile.emailVerified) {
      return fail(reply, 401, 'INVALID_GOOGLE_TOKEN', 'Verified Google email is required')
    }

    const email = profile.email.toLowerCase()
    const existing = await pool.query(
      'select id,email,name,password_hash,role from users where lower(email)=$1',
      [email],
    )
    let user: User
    if (existing.rowCount && existing.rows[0]) {
      const row = existing.rows[0]
      user = {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role as Role,
        passwordHash: row.password_hash,
      }
    } else {
      const id = crypto.randomUUID()
      const randomPassword = crypto.randomUUID() + crypto.randomUUID()
      const hash = await argon2.hash(randomPassword, { type: argon2.argon2id })
      await pool.query(
        'insert into users(id,email,name,password_hash,role) values($1,$2,$3,$4,$5)',
        [id, email, profile.name, hash, 'fan'],
      )
      user = { id, email, name: profile.name, role: 'fan', passwordHash: hash }
    }

    return {
      token: await tokenFor(user),
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    }
  })

  app.post('/api/auth/otp/request', async (req, reply) => {
    const parsed = otpRequestSchema.safeParse(req.body)
    if (!parsed.success) return fail(reply, 400, 'BAD_REQUEST', 'Enter a valid email address')

    if (!options.sendOtpEmail && !isSmtpConfigured()) {
      return fail(
        reply,
        503,
        'OTP_EMAIL_NOT_CONFIGURED',
        'Email OTP is not configured on the server yet. Set SMTP_USER and SMTP_PASS in backend/.env.',
      )
    }

    const email = parsed.data.email.toLowerCase()
    const now = Date.now()
    const windowMs = 15 * 60_000
    const ipKey = `ip:${req.ip}`
    const emailKey = `em:${email}`
    const ipHits = (otpRequestRate.get(ipKey) ?? []).filter((t) => now - t < windowMs)
    const emailHits = (otpRequestRate.get(emailKey) ?? []).filter((t) => now - t < windowMs)
    if (ipHits.length >= 10 || emailHits.length >= 3) {
      const oldest = emailHits.length >= 3 ? emailHits[0]! : ipHits[0]!
      reply.header('Retry-After', String(Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000))))
      return fail(reply, 429, 'RATE_LIMITED', 'Too many OTP requests. Please wait a few minutes.')
    }
    ipHits.push(now)
    emailHits.push(now)
    otpRequestRate.set(ipKey, ipHits)
    otpRequestRate.set(emailKey, emailHits)

    // Generic message always prevents email enumeration.
    const genericResponse = {
      ok: true,
      message: 'If an account exists for that email, a 6-digit verification code has been sent.',
    }

    const found = await pool.query('select id, email from users where lower(email)=$1', [email])
    const userRow = found.rows[0]
    if (!userRow) return genericResponse

    const otp = String(randomInt(100000, 1000000))
    const otpHash = hashOtpCode(email, otp)
    const expiresAt = new Date(now + OTP_EXPIRES_MINUTES * 60_000).toISOString()

    // Invalidate any previous unused OTPs for this user so only the newest code works.
    await pool.query(
      'update otp_codes set used_at = now() where user_id = $1 and used_at is null',
      [userRow.id],
    )
    await pool.query(
      'insert into otp_codes(id,user_id,email,otp_hash,attempts,expires_at) values($1,$2,$3,$4,0,$5)',
      [crypto.randomUUID(), userRow.id, email, otpHash, expiresAt],
    )

    const sender = options.sendOtpEmail ?? sendOtpEmail
    try {
      await sender({ to: email, otp, expiresMinutes: OTP_EXPIRES_MINUTES })
    } catch (err) {
      app.log.error({ err }, 'Failed to send OTP email')
      return fail(reply, 502, 'EMAIL_SEND_FAILED', 'Could not send OTP email. Please try again later.')
    }

    return genericResponse
  })

  app.post('/api/auth/otp/verify', async (req, reply) => {
    const parsed = otpVerifySchema.safeParse(req.body)
    if (!parsed.success) {
      return fail(
        reply,
        400,
        'BAD_REQUEST',
        parsed.error.issues[0]?.message ?? 'Enter a valid email, 6-digit OTP, and password (8+ chars).',
      )
    }

    const email = parsed.data.email.toLowerCase()
    const otpRes = await pool.query(
      `select id, user_id, otp_hash, attempts, expires_at, used_at
       from otp_codes
       where lower(email)=$1 and used_at is null
       order by created_at desc
       limit 1`,
      [email],
    )
    const otpRow = otpRes.rows[0]
    if (!otpRow) {
      return fail(reply, 401, 'INVALID_OTP', 'Invalid or expired verification code.')
    }
    if (new Date(otpRow.expires_at).getTime() <= Date.now()) {
      return fail(reply, 401, 'OTP_EXPIRED', 'Verification code has expired. Request a new one.')
    }
    if (Number(otpRow.attempts) >= OTP_MAX_ATTEMPTS) {
      return fail(reply, 429, 'OTP_LOCKED', 'Too many incorrect attempts. Request a new OTP.')
    }

    const expectedBuf = Buffer.from(String(otpRow.otp_hash), 'hex')
    const providedBuf = Buffer.from(hashOtpCode(email, parsed.data.otp), 'hex')
    const matches =
      expectedBuf.length === providedBuf.length && timingSafeEqual(expectedBuf, providedBuf)

    if (!matches) {
      await pool.query('update otp_codes set attempts = attempts + 1 where id = $1', [otpRow.id])
      return fail(reply, 401, 'INVALID_OTP', 'Invalid verification code.')
    }

    const client = await pool.connect()
    try {
      await client.query('begin')
      const consumed = await client.query(
        'update otp_codes set used_at = now() where id = $1 and used_at is null returning user_id',
        [otpRow.id],
      )
      if (!consumed.rowCount) {
        await client.query('rollback')
        return fail(reply, 401, 'INVALID_OTP', 'Verification code has already been used.')
      }

      if (parsed.data.newPassword) {
        const newHash = await argon2.hash(parsed.data.newPassword, { type: argon2.argon2id })
        await client.query('update users set password_hash = $1 where id = $2', [
          newHash,
          otpRow.user_id,
        ])
      }

      const uRes = await client.query(
        'select id,email,name,role,password_hash from users where id=$1',
        [otpRow.user_id],
      )
      await client.query('commit')
      const row = uRes.rows[0]
      if (!row) return fail(reply, 401, 'INVALID_OTP', 'Account not found.')

      const user: User = {
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role as Role,
        passwordHash: row.password_hash,
      }
      return {
        token: await tokenFor(user),
        user: { id: user.id, email: user.email, name: user.name, role: user.role },
      }
    } catch (err) {
      await client.query('rollback').catch(() => {})
      throw err
    } finally {
      client.release()
    }
  })

  app.get('/api/matches', async () => ({
    matches: [...matches].map(([id, s]) => dto(id, s)),
  }))

  app.get('/api/matches/:id', async (req, reply) => {
    const id = (req.params as { id: string }).id
    const s = current(id)
    if (!s) return fail(reply, 404, 'NOT_FOUND', 'Match not found')
    const match = dto(id, s)
    return { match, score: match.score, openOvers: getOpenOvers(id, s) }
  })

  app.get('/api/matches/:id/balls', async (req, reply) => {
    const id = (req.params as { id: string }).id
    if (!current(id)) return fail(reply, 404, 'NOT_FOUND', 'Match not found')
    const query = req.query as { since?: string; limit?: string }
    const raw = query.since
    if (raw === undefined) return { balls: [] }
    if (!/^\d+$/.test(raw)) {
      return fail(reply, 400, 'BAD_REQUEST', 'since must be a non-negative integer')
    }
    const sinceNum = Number(raw)
    const filtered = (balls.get(id) ?? []).filter((b) => b.seq > sinceNum)
    if (query.limit !== undefined && /^\d+$/.test(query.limit)) {
      const cap = Math.min(500, Math.max(1, Number(query.limit)))
      return { balls: filtered.slice(-cap) }
    }
    return { balls: filtered }
  })

  app.get('/api/matches/:id/leaderboard', async (req, reply) => {
    const id = (req.params as { id: string }).id
    if (!current(id)) return fail(reply, 404, 'NOT_FOUND', 'Match not found')
    const rawScope = (req.query as { scope?: string }).scope
    const scope = rawScope === 'all' ? 'all' : 'cycle'
    return { leaderboard: await leaderboard(id, scope) }
  })

  app.post('/api/matches/:id/predictions', async (req, reply) => {
    const user = await auth(req)
    if (!user) return fail(reply, 401, 'UNAUTHORIZED', 'Sign in to predict')
    const parsed = predictionSchema.safeParse(req.body)
    if (!parsed.success) return fail(reply, 400, 'BAD_REQUEST', 'Invalid prediction')
    const id = (req.params as { id: string }).id
    const s = current(id)
    if (!s) return fail(reply, 404, 'NOT_FOUND', 'Match not found')
    const p = parsed.data
    if (!getOpenOvers(id, s).some((o) => o.innings === p.innings && o.over === p.over)) {
      return fail(reply, 409, 'LOCKED', 'Prediction window is closed')
    }

    const client = await pool.connect()
    try {
      await client.query('begin')
      await client.query(
        `insert into overs(id,match_id,cycle,innings,over_no,status)
         values($1,$2,$3,$4,$5,'OPEN')
         on conflict(match_id,cycle,innings,over_no) do nothing`,
        [crypto.randomUUID(), id, s.cycle, p.innings, p.over],
      )
      const locked = await client.query(
        `select status from overs
         where match_id=$1 and cycle=$2 and innings=$3 and over_no=$4
         for share`,
        [id, s.cycle, p.innings, p.over],
      )
      if (locked.rows[0]?.status !== 'OPEN') {
        await client.query('rollback')
        return fail(reply, 409, 'LOCKED', 'Over has started')
      }
      const r = await client.query(
        `insert into predictions(id,match_id,cycle,innings,over,user_id,bucket)
         values($1,$2,$3,$4,$5,$6,$7)
         returning id,innings,over,bucket,points,created_at`,
        [crypto.randomUUID(), id, s.cycle, p.innings, p.over, user.id, p.bucket],
      )
      await client.query('commit')
      const x = r.rows[0]
      return {
        prediction: {
          id: x.id,
          innings: x.innings,
          over: x.over,
          bucket: x.bucket,
          points: x.points,
          createdAt: new Date(x.created_at).toISOString(),
        },
      }
    } catch (e) {
      await client.query('rollback').catch(() => {})
      if ((e as { code?: string }).code === '23505') {
        return fail(reply, 409, 'ALREADY_PREDICTED', 'You already predicted this over')
      }
      throw e
    } finally {
      client.release()
    }
  })

  app.post('/api/matches/:id/chat', async (req, reply) => {
    const user = await auth(req)
    if (!user) return fail(reply, 401, 'UNAUTHORIZED', 'Sign in to chat')
    const parsed = chatSchema.safeParse(req.body)
    if (!parsed.success) {
      return fail(reply, 400, 'BAD_REQUEST', 'Message must be 1 to 280 characters')
    }
    const id = (req.params as { id: string }).id
    if (!current(id)) return fail(reply, 404, 'NOT_FOUND', 'Match not found')
    const now = Date.now()
    const times = (chatRate.get(user.id) ?? []).filter((t) => now - t < 10000)
    if (times.length >= 5) {
      reply.header(
        'Retry-After',
        String(Math.max(1, Math.ceil((10000 - (now - times[0])) / 1000))),
      )
      return fail(reply, 429, 'RATE_LIMITED', 'Slow down before sending another message')
    }
    const text = parsed.data.text
    const moderation = await llm.moderateChat(text)
    if (moderation.blocked) {
      return fail(reply, 422, 'MODERATION_BLOCKED', 'Message could not be posted')
    }
    times.push(now)
    chatRate.set(user.id, times)
    const message = {
      id: crypto.randomUUID(),
      userId: user.id,
      name: user.name,
      text,
      createdAt: new Date().toISOString(),
    }
    await pool.query(
      'insert into chat_messages(id,match_id,user_id,text,created_at) values($1,$2,$3,$4,$5)',
      [message.id, id, user.id, text, message.createdAt],
    )
    hub.publishEvent({ type: 'chat', message })
    return { message }
  })

  app.post('/api/matches/:id/ask', async (req, reply) => {
    const user = await auth(req)
    if (!user) return fail(reply, 401, 'UNAUTHORIZED', 'Sign in to ask')
    const p = askSchema.safeParse(req.body)
    if (!p.success) {
      return fail(reply, 400, 'BAD_REQUEST', 'Question must be 1 to 500 characters')
    }
    const now = Date.now()
    const times = (asks.get(user.id) ?? []).filter((t) => now - t < 60000)
    if (times.length >= 10) {
      reply.header('Retry-After', '60')
      return fail(reply, 429, 'RATE_LIMITED', 'Too many questions; try again shortly')
    }
    times.push(now)
    asks.set(user.id, times)

    const id = (req.params as { id: string }).id
    const s = current(id)
    if (!s) return fail(reply, 404, 'NOT_FOUND', 'Match not found')

    const q = p.data.question.toLowerCase()
    if (/weather|other match|prediction|predict|tomorrow|forecast/.test(q)) {
      return { answer: 'I can only answer questions from this match data.' }
    }

    const rows = (balls.get(id) ?? []).filter(
      (b) => b.cycle === s.cycle && b.innings === s.innings,
    )
    const top = new Map<string, number>()
    const byBowler = new Map<string, number>()
    for (const b of rows) {
      top.set(b.batter, (top.get(b.batter) ?? 0) + b.runs)
      if (b.wicket) byBowler.set(b.bowler, (byBowler.get(b.bowler) ?? 0) + 1)
    }
    const best = [...top].sort((a, b) => b[1] - a[1])[0]
    const lastWicket = [...rows].reverse().find((b) => b.wicket)
    const allPlayers = [
      ...new Set([
        ...PLAYERS.flat(),
        ...rows.map((b) => b.batter),
        ...rows.map((b) => b.bowler),
      ]),
    ]
    const player = allPlayers.find((n) => {
      const lower = n.toLowerCase()
      return q.includes(lower) || lower.split(' ').some((part) => part.length >= 4 && q.includes(part))
    })

    const llmIntent = await llm.classifyIntent(p.data.question, allPlayers)
    if (llmIntent) {
      if (llmIntent.intent === 'unsupported') {
        return { answer: 'I can only answer questions from this match data.' }
      }
      if (llmIntent.intent === 'score') {
        return {
          answer: `${s.teams[s.innings - 1]} have ${s.runs} runs for ${s.wickets} wickets in ${overs(s.legal)} overs.`,
        }
      }
      if (llmIntent.intent === 'run_rate') {
        return { answer: `The current run rate is ${runRate(s.runs, s.legal).toFixed(2)}.` }
      }
      if (llmIntent.intent === 'required_rate') {
        if (s.innings === 2 && s.target !== null) {
          const rrr = s.legal >= 120 ? 0 : runRate(s.target - s.runs, 120 - s.legal)
          return { answer: `The required run rate is ${rrr.toFixed(2)}.` }
        }
        return { answer: 'There is no required run rate yet in the first innings.' }
      }
      if (llmIntent.intent === 'top_scorer') {
        return {
          answer: best
            ? `${best[0]} is the top scorer with ${best[1]} runs.`
            : 'No runs have been scored yet in this innings.',
        }
      }
      if (llmIntent.intent === 'batter_runs' && llmIntent.player) {
        return {
          answer: `${llmIntent.player} has scored ${top.get(llmIntent.player) ?? 0} runs in this innings.`,
        }
      }
      if (llmIntent.intent === 'bowler_wickets' && llmIntent.player) {
        return {
          answer: `${llmIntent.player} has taken ${byBowler.get(llmIntent.player) ?? 0} wickets in this innings.`,
        }
      }
      if (llmIntent.intent === 'last_over') {
        const lastBall = rows[rows.length - 1]
        if (!lastBall) return { answer: 'No deliveries have been bowled in this innings yet.' }
        const ovRows = rows.filter((b) => b.over === lastBall.over)
        const ovRuns = ovRows.reduce((sum, b) => sum + b.runs + b.extras, 0)
        const ovWkts = ovRows.filter((b) => b.wicket).length
        return {
          answer: `In over ${lastBall.over}, ${ovRuns} run${ovRuns === 1 ? '' : 's'} and ${ovWkts} wicket${ovWkts === 1 ? '' : 's'} came from ${ovRows.length} deliver${ovRows.length === 1 ? 'y' : 'ies'}.`,
        }
      }
      if (llmIntent.intent === 'boundaries') {
        const fours = rows.filter((b) => b.runs === 4).length
        const sixes = rows.filter((b) => b.runs === 6).length
        return { answer: `There have been ${fours + sixes} boundaries (${fours} fours and ${sixes} sixes) in this innings.` }
      }
      if (llmIntent.intent === 'last_wicket') {
        return {
          answer: lastWicket
            ? `The last wicket was ${lastWicket.batter}, dismissed ${lastWicket.wicket}.`
            : 'No wickets have fallen yet in this innings.',
        }
      }
    }

    let answer = 'I can only answer questions from this match data.'
    if (/required rate|run rate needed/.test(q) && s.innings === 2 && s.target !== null) {
      const rrr = s.legal >= 120 ? 0 : runRate(s.target - s.runs, 120 - s.legal)
      answer = `The required run rate is ${rrr.toFixed(2)}.`
    } else if (/last over/.test(q)) {
      const lastBall = rows[rows.length - 1]
      if (!lastBall) {
        answer = 'No deliveries have been bowled in this innings yet.'
      } else {
        const ovRows = rows.filter((b) => b.over === lastBall.over)
        const ovRuns = ovRows.reduce((sum, b) => sum + b.runs + b.extras, 0)
        const ovWkts = ovRows.filter((b) => b.wicket).length
        answer = `In over ${lastBall.over}, ${ovRuns} run${ovRuns === 1 ? '' : 's'} and ${ovWkts} wicket${ovWkts === 1 ? '' : 's'} came from ${ovRows.length} deliver${ovRows.length === 1 ? 'y' : 'ies'}.`
      }
    } else if (/score|how many runs|current score/.test(q)) {
      answer = `${s.teams[s.innings - 1]} have ${s.runs} runs for ${s.wickets} wickets in ${overs(s.legal)} overs.`
    } else if (/run rate/.test(q)) {
      answer = `The current run rate is ${runRate(s.runs, s.legal).toFixed(2)}.`
    } else if (/boundary|boundaries|fours|sixes/.test(q)) {
      const count = rows.filter((b) => (/six/.test(q) ? b.runs === 6 : b.runs === 4)).length
      answer = `There have been ${count} ${/six/.test(q) ? 'sixes' : 'fours'} in this innings.`
    } else if (/last wicket|who was out/.test(q) && lastWicket) {
      answer = `The last wicket was ${lastWicket.batter}, dismissed ${lastWicket.wicket}.`
    } else if (/bowler|wicket/.test(q) && player) {
      answer = `${player} has taken ${byBowler.get(player) ?? 0} wickets in this innings.`
    } else if (/top scorer|most runs/.test(q) && best) {
      answer = `${best[0]} is the top scorer with ${best[1]} runs.`
    } else if (player && /runs|scor/.test(q)) {
      answer = `${player} has scored ${top.get(player) ?? 0} runs in this innings.`
    }
    return { answer }
  })

  app.post('/api/matches/:id/simulate', async (req, reply) => {
    const user = await auth(req, ['admin'])
    if (!user) {
      const any = await auth(req)
      return fail(
        reply,
        any ? 403 : 401,
        any ? 'FORBIDDEN' : 'UNAUTHORIZED',
        any ? 'Admin role required' : 'Sign in to simulate',
      )
    }
    const p = simSchema.safeParse(req.body ?? {})
    if (!p.success) return fail(reply, 400, 'BAD_REQUEST', 'Invalid action')
    const id = (req.params as { id: string }).id
    if (!current(id)) return fail(reply, 404, 'NOT_FOUND', 'Match not found')

    if (p.data.action === 'pause') {
      paused.set(id, Date.now() + 60000)
    } else if (p.data.action === 'resume') {
      paused.delete(id)
    } else {
      await emitBall(id)
    }
    return { ok: true as const, seq: current(id)?.lastSeq ?? seq }
  })

  app.setNotFoundHandler((req, reply) => {
    if (!req.url.startsWith('/api/') && req.url !== '/ws' && existsSync(webRoot)) {
      const cleanPath = (req.url.split('?')[0] ?? '/').replace(/\/+$/, '') || '/'
      if (cleanPath !== '/' && !cleanPath.includes('..')) {
        // Next.js 16 static export maps /<route>/__next.<seg>.__PAGE__.txt -> /<route>/__next.<seg>/__PAGE__.txt
        const nestedRscMatch = cleanPath.match(/^\/([a-z0-9\-_/]+)\/(__next\.[a-z0-9\-_]+)\.__PAGE__\.txt$/i)
        if (nestedRscMatch) {
          const rscPath = `${nestedRscMatch[1]}/${nestedRscMatch[2]}/__PAGE__.txt`
          const absRsc = resolve(webRoot, rscPath)
          if (absRsc.startsWith(webRoot) && existsSync(absRsc)) {
            return reply.type('text/plain; charset=utf-8').sendFile(rscPath)
          }
          return fail(reply, 404, 'NOT_FOUND', 'Route not found')
        }
        if (/^\/[a-z0-9\-_/]+$/i.test(cleanPath)) {
          const htmlFile = `${cleanPath.slice(1)}.html`
          if (existsSync(resolve(webRoot, htmlFile))) {
            return reply.type('text/html').sendFile(htmlFile)
          }
        }
        // Never serve index.html for missing static assets or RSC .txt payloads.
        if (/\.[a-z0-9]+$/i.test(cleanPath)) {
          return fail(reply, 404, 'NOT_FOUND', 'Asset not found')
        }
      }
      return reply.type('text/html').sendFile('index.html')
    }
    return fail(reply, 404, 'NOT_FOUND', 'Route not found')
  })

  async function emitBall(id: string) {
    const s = current(id)
    if (!s || !dbReady) return

    // If streaming a real Sportmonks match, pull the next real delivery in sequence.
    const nextReal = realFeed ? realFeed.deliveries[realIndex] : null
    if (realFeed && nextReal && nextReal.innings !== s.innings) {
      // Real match transitioned from 1st innings (S1) to 2nd innings (S2).
      const listNow = balls.get(id) ?? []
      const innRows = listNow.filter((b) => b.cycle === s.cycle && b.innings === s.innings)
      const summary = buildInningsSummary(
        innRows,
        s.teams[s.innings - 1],
        s.runs,
        s.wickets,
        s.legal,
      )
      hub.publishEvent({
        type: 'summary',
        cycle: s.cycle,
        innings: s.innings,
        text: summary.text,
        highlights: summary.highlights,
      })
      s.target = s.runs + 1
      s.innings = 2
      s.runs = 0
      s.wickets = 0
      s.legal = 0
      await pool.query(
        'update matches set cycle=$2,innings=$3,runs=$4,wickets=$5,legal=$6,target=$7 where id=$1',
        [id, s.cycle, s.innings, s.runs, s.wickets, s.legal, s.target],
      )
    }

    const activeReal = realFeed ? realFeed.deliveries[realIndex] : null
    const over = activeReal ? activeReal.over : Math.floor(s.legal / 6) + 1
    const bi = activeReal ? activeReal.ball : (s.legal % 6) + 1

    const client = await pool.connect()
    try {
      await client.query('begin')
      await client.query(
        `insert into overs(id,match_id,cycle,innings,over_no,status)
         values($1,$2,$3,$4,$5,'OPEN')
         on conflict(match_id,cycle,innings,over_no) do nothing`,
        [crypto.randomUUID(), id, s.cycle, s.innings, over],
      )
      await client.query(
        `update overs set status='LOCKED'
         where match_id=$1 and cycle=$2 and innings=$3 and over_no=$4 and status='OPEN'`,
        [id, s.cycle, s.innings, over],
      )
      await client.query('commit')
    } catch (e) {
      await client.query('rollback')
      throw e
    } finally {
      client.release()
    }

    const overKey = `${id}:${s.cycle}:${s.innings}:${over}`
    open.set(overKey, { runs: open.get(overKey)?.runs ?? 0, started: true })

    let batter: string
    let bowler: string
    let legal: boolean
    let runs: number
    let extras: number
    let extraType: null | 'wide' | 'noball' | 'bye' | 'legbye'
    let wicket: string | null
    let commentary: string

    if (activeReal) {
      batter = activeReal.batter
      bowler = activeReal.bowler
      legal = activeReal.legal
      runs = activeReal.runs
      extras = activeReal.extras
      extraType = activeReal.extraType
      wicket = activeReal.wicket
      commentary = activeReal.commentary
      s.runs += runs + extras
      if (wicket) s.wickets++
      if (legal) s.legal++
      realIndex++
    } else {
      batter = PLAYERS[s.innings - 1][(Math.floor(s.runs / 13) + s.wickets) % 11]
      bowler = PLAYERS[1 - (s.innings - 1)][(over - 1) % 11]
      const n = seededRoll(s.cycle, s.lastSeq + 1)
      legal = n >= 0.08
      runs = n < 0.14 ? 0 : n < 0.35 ? 1 : n < 0.5 ? 2 : n < 0.55 ? 3 : n < 0.73 ? 4 : n < 0.8 ? 6 : 0
      extraType = null
      extras = 0
      wicket = null

      if (!legal) {
        extraType = n < 0.04 ? 'wide' : 'noball'
        extras = 1
        runs = 0
      } else if (n > 0.94) {
        wicket = 'bowled'
        runs = 0
        s.wickets++
      } else if (n > 0.88) {
        extraType = n > 0.91 ? 'bye' : 'legbye'
        extras = 1
        runs = 0
      } else {
        s.runs += runs
      }
      s.runs += extras
      if (legal) s.legal++
      commentary = templateCommentary({
        over,
        ball: bi,
        batter,
        bowler,
        runs: runs + extras,
        extras,
        extraType,
        wicket,
      })
    }

    const total = runs + extras
    const ov = open.get(overKey) ?? { runs: 0, started: true }
    ov.runs += total
    open.set(overKey, ov)

    seq = Math.max(seq, s.lastSeq) + 1
    s.lastSeq = seq
    const score = {
      runs: s.runs,
      wickets: s.wickets,
      overs: overs(s.legal),
      runRate: runRate(s.runs, s.legal),
    }

    const ball: BallDto = {
      seq,
      matchId: id,
      cycle: s.cycle,
      innings: s.innings,
      over,
      ball: bi,
      legal,
      batter,
      bowler,
      runs,
      extras,
      extraType,
      wicket,
      score,
      commentary: null,
      ts: new Date().toISOString(),
    }

    const persist = await pool.connect()
    try {
      await persist.query('begin')
      await persist.query(
        `insert into balls(
          match_id,seq,cycle,innings,over_no,ball_in_over,legal,batter,bowler,runs,extras,extra_type,wicket,runs_total,wickets_total,legal_total,commentary,created_at
        ) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
        [
          id,
          seq,
          s.cycle,
          s.innings,
          over,
          bi,
          legal,
          batter,
          bowler,
          runs,
          extras,
          extraType,
          wicket,
          s.runs,
          s.wickets,
          s.legal,
          commentary,
          ball.ts,
        ],
      )
      await persist.query(
        'update matches set cycle=$2,innings=$3,runs=$4,wickets=$5,legal=$6,target=$7,last_seq=$8 where id=$1',
        [id, s.cycle, s.innings, s.runs, s.wickets, s.legal, s.target, s.lastSeq],
      )
      await persist.query('commit')
    } catch (e) {
      await persist.query('rollback')
      throw e
    } finally {
      persist.release()
    }

    let list = balls.get(id) ?? []
    list.push({ ...ball, commentary })
    if (list.length > 20000) list = list.slice(-20000)
    balls.set(id, list)

    hub.publishEvent({ type: 'ball', ...ball })
    hub.publishEvent({ type: 'commentary', seq, text: commentary, source: 'template' })

    // Async AI commentary enhancement (never blocks scoring or WS ball fan-out).
    const facts = { over, ball: bi, batter, bowler, runs: runs + extras, extras, extraType, wicket }
    const factsHash = hashBallFacts(facts)
    void (async () => {
      try {
        const cached = await pool.query(
          'select line, source from commentary_cache where facts_hash=$1',
          [factsHash],
        )
        if (cached.rows[0]) {
          const line = String(cached.rows[0].line)
          const src = cached.rows[0].source === 'llm' ? 'llm' : 'template'
          if (src === 'llm' && line !== commentary) {
            await pool.query('update balls set commentary=$1 where match_id=$2 and seq=$3', [
              line,
              id,
              seq,
            ])
            hub.publishEvent({ type: 'commentary', seq, text: line, source: 'llm' })
          }
          return
        }
        const [generated] = await llm.generateCommentaryBatch([facts], PLAYERS.flat())
        if (!generated) return
        await pool.query(
          'insert into commentary_cache(facts_hash,line,source) values($1,$2,$3) on conflict(facts_hash) do nothing',
          [factsHash, generated.text, generated.source],
        )
        if (generated.source === 'llm') {
          await pool.query('update balls set commentary=$1 where match_id=$2 and seq=$3', [
            generated.text,
            id,
            seq,
          ])
          hub.publishEvent({ type: 'commentary', seq, text: generated.text, source: 'llm' })
        }
      } catch {
        // Keep scoring & live feed completely isolated from commentary failures.
      }
    })()

    const realMatchDone = realFeed !== null && realIndex >= realFeed.deliveries.length
    const overEnded = legal && s.legal % 6 === 0
    const inningsEnded = realFeed
      ? realMatchDone
      : s.wickets >= 10 ||
        s.legal >= 120 ||
        (s.innings === 2 && s.target !== null && s.runs >= s.target)

    if (overEnded || inningsEnded) {
      await pool.query(
        `update overs set status='SCORED',runs=$5,bucket=$6
         where match_id=$1 and cycle=$2 and innings=$3 and over_no=$4`,
        [id, s.cycle, s.innings, over, ov.runs, bucketOf(ov.runs)],
      )
      await pool.query(
        `update predictions
         set points = case
           when bucket = $1 then 10
           when abs(
             (case bucket when '0-5' then 0 when '6-10' then 1 else 2 end) -
             (case $1 when '0-5' then 0 when '6-10' then 1 else 2 end)
           ) = 1 then 3
           else 0
         end
         where match_id=$2 and cycle=$3 and innings=$4 and over=$5`,
        [bucketOf(ov.runs), id, s.cycle, s.innings, over],
      )
      await announceLeaderboard(id)

      if (inningsEnded) {
        const innRows = list.filter((b) => b.cycle === s.cycle && b.innings === s.innings)
        const summary = buildInningsSummary(
          innRows,
          s.teams[s.innings - 1],
          s.runs,
          s.wickets,
          s.legal,
        )
        hub.publishEvent({
          type: 'summary',
          cycle: s.cycle,
          innings: s.innings,
          text: realFeed?.note ? `${summary.text} ${realFeed.note}.` : summary.text,
          highlights: summary.highlights,
        })
        void pool
          .query(
            `insert into summaries(id,match_id,cycle,innings,text,highlights)
             values($1,$2,$3,$4,$5,$6::jsonb)
             on conflict(match_id,cycle,innings) do nothing`,
            [
              crypto.randomUUID(),
              id,
              s.cycle,
              s.innings,
              realFeed?.note ? `${summary.text} ${realFeed.note}.` : summary.text,
              JSON.stringify(summary.highlights),
            ],
          )
          .catch(() => {})

        if (realFeed) {
          realIndex = 0
          s.cycle++
          s.innings = 1
          s.runs = 0
          s.wickets = 0
          s.legal = 0
          s.target = null
        } else if (s.innings === 1) {
          s.target = s.runs + 1
          s.innings = 2
          s.runs = 0
          s.wickets = 0
          s.legal = 0
        } else {
          s.cycle++
          s.innings = 1
          s.runs = 0
          s.wickets = 0
          s.legal = 0
          s.target = null
        }
        await pool.query(
          'update matches set cycle=$2,innings=$3,runs=$4,wickets=$5,legal=$6,target=$7 where id=$1',
          [id, s.cycle, s.innings, s.runs, s.wickets, s.legal, s.target],
        )
      }
    }

    hub.publishEvent({ type: 'prediction_window', openOvers: getOpenOvers(id, s) })
  }

  app.addHook('onReady', async () => {
    if (options.startSimulator !== true && !options.pool) return
    try {
      const schema = await readFile(new URL('./db/schema.sql', import.meta.url), 'utf8')
      await pool.query({ text: schema })
      const r = await pool.query('select * from matches')
      for (const x of r.rows) {
        matches.set(x.id, {
          cycle: x.cycle,
          innings: x.innings,
          runs: x.runs,
          wickets: x.wickets,
          legal: x.legal,
          lastSeq: Number(x.last_seq),
          target: x.target,
          status: x.status,
          teams: x.teams,
        })
      }
      const id = [...matches.keys()][0] ?? 'demo'
      const s = matches.get(id)
      const syncRealLiveState = async () => {
        if (!realLiveMode || !s) return
        const loaded = await sportmonks.getRealMatchFeed({ liveOnly: true })
        if (!loaded) {
          // No real match live right now -> keep always-live demo simulator running!
          if (realFeed) {
            realFeed = null
            s.teams = DEFAULT_TEAMS
            s.status = 'live'
            await pool
              .query("update matches set teams=$2::jsonb,status='live' where id=$1", [
                id,
                JSON.stringify(DEFAULT_TEAMS),
              ])
              .catch(() => {})
            app.log.info(
              'No live Sportmonks match in progress; continuing always-live demo simulator.',
            )
          } else if (s.status !== 'live') {
            s.teams = DEFAULT_TEAMS
            s.status = 'live'
            await pool
              .query("update matches set teams=$2::jsonb,status='live' where id=$1", [
                id,
                JSON.stringify(DEFAULT_TEAMS),
              ])
              .catch(() => {})
          }
          if (!timer) {
            timer = setInterval(() => {
              for (const [mId, until] of paused) {
                if (Date.now() >= until) paused.delete(mId)
              }
              if (!paused.size) void emitBall('demo').catch((e) => app.log.error(e))
            }, 2500)
          }
          return
        }

        const wasSame = realFeed?.fixtureId === loaded.fixtureId
        realFeed = loaded
        s.status = 'live'
        const teamsChanged =
          s.teams[0] !== loaded.teams[0] || s.teams[1] !== loaded.teams[1]
        if (teamsChanged) {
          s.teams = loaded.teams
          s.cycle += 1
          s.innings = 1
          s.runs = 0
          s.wickets = 0
          s.legal = 0
          s.target = null
          realIndex = 0
          await pool.query(
            "update matches set teams=$2::jsonb,status='live',cycle=$3,innings=1,runs=0,wickets=0,legal=0,target=null where id=$1",
            [id, JSON.stringify(loaded.teams), s.cycle],
          )
          await pool.query('delete from balls where match_id=$1', [id])
          balls.set(id, [])
          hub.seed([])
          open.clear()
          app.log.info(
            { fixtureId: loaded.fixtureId, teams: loaded.teams, deliveries: loaded.deliveries.length },
            'Loaded active live Sportmonks match feed',
          )
        } else if (!wasSame) {
          await pool.query("update matches set status='live' where id=$1", [id]).catch(() => {})
          const countRes = await pool.query(
            'select count(*)::int as cnt from balls where match_id=$1 and cycle=$2',
            [id, s.cycle],
          )
          const played = Number(countRes.rows[0]?.cnt ?? 0)
          realIndex = played % loaded.deliveries.length
          app.log.info(
            { fixtureId: loaded.fixtureId, teams: loaded.teams, resumedAt: realIndex },
            'Resumed active live Sportmonks match feed',
          )
        }

        if (!timer) {
          if (!paused.size && (balls.get(id)?.length ?? 0) === 0) {
            await emitBall(id).catch((e) => app.log.error(e))
          }
          timer = setInterval(() => {
            for (const [mId, until] of paused) {
              if (Date.now() >= until) paused.delete(mId)
            }
            if (!paused.size) {
              void emitBall('demo').catch((e) => app.log.error(e))
            }
          }, 2500)
        }
      }

      const loadRealFeedAndStart = async () => {
        if (realLiveMode) {
          await syncRealLiveState()
          livePollTimer = setInterval(() => {
            void syncRealLiveState().catch((e) => app.log.error(e))
          }, 60_000)
          return
        }
        if (options.startSimulator === true) {
          timer = setInterval(() => {
            for (const [mId, until] of paused) {
              if (Date.now() >= until) paused.delete(mId)
            }
            if (!paused.size) void emitBall('demo').catch((e) => app.log.error(e))
          }, 2500)
        }
      }
      if (s) {
        seq = s.lastSeq
        const b = await pool.query({
          text: 'select * from (select * from balls where match_id=$1 order by seq desc limit 20000) q order by seq',
          values: [id],
        })
        const restored: BallDto[] = b.rows.map((x) => ({
          seq: Number(x.seq),
          matchId: id,
          cycle: x.cycle,
          innings: x.innings,
          over: x.over_no,
          ball: x.ball_in_over,
          legal: x.legal,
          batter: x.batter,
          bowler: x.bowler,
          runs: x.runs,
          extras: x.extras,
          extraType: x.extra_type,
          wicket: x.wicket,
          score: {
            runs: x.runs_total,
            wickets: x.wickets_total,
            overs: overs(x.legal_total),
            runRate: runRate(x.runs_total, x.legal_total),
          },
          commentary: x.commentary,
          ts: new Date(x.created_at).toISOString(),
        }))
        balls.set(id, restored)
        for (const ball of restored) {
          if (ball.cycle === s.cycle) {
            const k = `${id}:${ball.cycle}:${ball.innings}:${ball.over}`
            const existing = open.get(k) ?? { runs: 0, started: true }
            existing.runs += ball.runs + ball.extras
            existing.started = true
            open.set(k, existing)
          }
        }
        hub.seed(restored.map((x) => ({ type: 'ball', ...x })))

        const chatsLoaded = await pool.query({
          text: `select c.id,c.user_id,u.name,c.text,c.created_at
                 from (select * from chat_messages where match_id=$1 order by created_at desc limit 50) c
                 join users u on u.id=c.user_id
                 order by c.created_at`,
          values: [id],
        })
        hub.seedChat(
          chatsLoaded.rows.map((x) => ({
            type: 'chat',
            message: {
              id: x.id,
              userId: x.user_id,
              name: x.name,
              text: x.text,
              createdAt: new Date(x.created_at).toISOString(),
            },
          })),
        )
      }
      dbReady = true
      pruneTimer = setInterval(() => {
        void pool
          .query(
            "delete from balls b where b.match_id='demo' and b.seq not in (select seq from balls where match_id='demo' order by seq desc limit 20000)",
          )
          .then(() =>
            pool.query(
              "delete from chat_messages where match_id='demo' and id not in (select id from chat_messages where match_id='demo' order by created_at desc limit 2000)",
            ),
          )
          .catch((e) => app.log.error(e))
      }, 3600000)
      if (options.startSimulator === true) {
        void loadRealFeedAndStart().catch((e) => app.log.error(e))
      }
    } catch (e) {
      app.log.warn({ err: e }, 'PostgreSQL unavailable; database routes require PostgreSQL')
    }
  })

  app.addHook('onClose', async () => {
    if (timer) clearInterval(timer)
    if (livePollTimer) clearInterval(livePollTimer)
    if (pruneTimer) clearInterval(pruneTimer)
    if (ownsPool && poolInstance) await poolInstance.end()
  })

  return app
}
