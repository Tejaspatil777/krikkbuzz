import { afterEach, describe, expect, it } from 'vitest'
import type { FastifyInstance } from 'fastify'
import type { Pool } from 'pg'
import { buildApp } from '../src/app'
import { createPglitePool } from '../src/db/pglite-pool'

describe('Email OTP login & password reset', () => {
  let app: FastifyInstance | null = null
  let pool: Pool | null = null

  afterEach(async () => {
    if (app) await app.close()
    if (pool) await pool.end()
    app = null
    pool = null
  })

  it('sends hashed 6-digit OTP, allows login + password reset, and prevents reuse', async () => {
    let sentOtp = ''
    let sentTo = ''
    pool = createPglitePool()
    app = buildApp({
      pool,
      quiet: true,
      sendOtpEmail: async ({ to, otp }) => {
        sentTo = to
        sentOtp = otp
      },
    })
    await app.ready()

    const signup = await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: 'otpuser@example.com', password: 'oldpassword123', name: 'OTP Fan' },
    })
    expect(signup.statusCode).toBe(200)

    // Unknown email returns the exact same generic 200 (no enumeration) and sends no email
    const unknown = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/request',
      payload: { email: 'nobody@example.com' },
    })
    expect(unknown.statusCode).toBe(200)
    expect(sentOtp).toBe('')

    const reqOtp = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/request',
      payload: { email: 'OTPUSER@example.com' },
    })
    expect(reqOtp.statusCode).toBe(200)
    expect(reqOtp.json()).toEqual(unknown.json())
    expect(sentTo).toBe('otpuser@example.com')
    expect(sentOtp).toMatch(/^\d{6}$/)

    // DB stores ONLY a hash, never the plaintext OTP
    const stored = await pool.query('select otp_hash from otp_codes')
    expect(stored.rows[0].otp_hash).not.toBe(sentOtp)

    // Verify OTP + set new password
    const verified = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: { email: 'otpuser@example.com', otp: sentOtp, newPassword: 'newpassword456' },
    })
    expect(verified.statusCode).toBe(200)
    expect(verified.json().token).toBeTruthy()
    expect(verified.json().user.email).toBe('otpuser@example.com')

    // Reusing the same OTP must fail
    const reused = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: { email: 'otpuser@example.com', otp: sentOtp },
    })
    expect(reused.statusCode).toBe(401)

    // Old password no longer works; new password works!
    const oldLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'otpuser@example.com', password: 'oldpassword123' },
    })
    expect(oldLogin.statusCode).toBe(401)

    const newLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'otpuser@example.com', password: 'newpassword456' },
    })
    expect(newLogin.statusCode).toBe(200)
  }, 15_000)

  it('locks OTP after 5 incorrect attempts', async () => {
    let sentOtp = ''
    pool = createPglitePool()
    app = buildApp({
      pool,
      quiet: true,
      sendOtpEmail: async ({ otp }) => {
        sentOtp = otp
      },
    })
    await app.ready()

    await app.inject({
      method: 'POST',
      url: '/api/auth/signup',
      payload: { email: 'locktest@example.com', password: 'password123', name: 'Lock Fan' },
    })
    await app.inject({
      method: 'POST',
      url: '/api/auth/otp/request',
      payload: { email: 'locktest@example.com' },
    })
    const wrongOtp = sentOtp === '000000' ? '111111' : '000000'

    for (let i = 0; i < 5; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/otp/verify',
        payload: { email: 'locktest@example.com', otp: wrongOtp },
      })
      expect(res.statusCode).toBe(401)
    }

    const locked = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: { email: 'locktest@example.com', otp: sentOtp },
    })
    expect(locked.statusCode).toBe(429)
  }, 15_000)
})
