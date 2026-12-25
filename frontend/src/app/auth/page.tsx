'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react'
import { ThemeToggle } from '@/components/ThemeToggle'
import { ApiClientError, googleLogin, login, requestEmailOtp, signup, verifyEmailOtp } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { GOOGLE_CLIENT_ID } from '@/lib/config'

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: { credential?: string }) => void
            auto_select?: boolean
          }) => void
          renderButton: (
            parent: HTMLElement,
            options: {
              theme?: 'outline' | 'filled_blue' | 'filled_black'
              size?: 'large' | 'medium' | 'small'
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin'
              shape?: 'rectangular' | 'pill' | 'circle' | 'square'
              width?: number
            },
          ) => void
        }
      }
    }
  }
}

function GoogleGlyph() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.29 6.62l3.99 3.09C6.23 6.86 8.88 4.75 12 4.75Z"
      />
    </svg>
  )
}

let gisInitializedClientId: string | null = null
let latestGoogleCredentialHandler: ((credential?: string) => void) | null = null

export default function AuthPage() {
  const router = useRouter()
  const { setSession } = useAuth()
  const gisContainerRef = useRef<HTMLDivElement | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [gisReady, setGisReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mode, setMode] = useState<'login' | 'signup' | 'otp'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [otpNotice, setOtpNotice] = useState<string | null>(null)

  const handleOtpRequest = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    setOtpNotice(null)
    try {
      const res = await requestEmailOtp(email.trim())
      setOtpSent(true)
      setOtpNotice(res.message)
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Could not send OTP right now. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleOtpVerify = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const payload: { email: string; otp: string; newPassword?: string } = {
        email: email.trim(),
        otp: otpCode.trim(),
      }
      if (newPassword.length > 0) {
        payload.newPassword = newPassword
      }
      const auth = await verifyEmailOtp(payload)
      setSession(auth)
      router.push('/')
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Could not verify OTP. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const auth =
        mode === 'signup'
          ? await signup({ email: email.trim(), password, name: name.trim() })
          : await login({ email: email.trim(), password })
      setSession(auth)
      router.push('/')
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not complete authentication. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleCredential = useCallback(
    async (credential?: string) => {
      if (!credential) {
        setError('Google did not return a sign-in token. Please try again.')
        return
      }
      setSubmitting(true)
      setError(null)
      try {
        const auth = await googleLogin({ idToken: credential })
        setSession(auth)
        router.push('/')
      } catch (err) {
        if (err instanceof ApiClientError) {
          setError(err.message)
        } else {
          setError('Could not complete Google sign-in. Please try again.')
        }
      } finally {
        setSubmitting(false)
      }
    },
    [router, setSession],
  )

  useEffect(() => {
    latestGoogleCredentialHandler = (credential?: string) => {
      void handleCredential(credential)
    }
    return () => {
      latestGoogleCredentialHandler = null
    }
  }, [handleCredential])

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return

    let cancelled = false
    const renderGoogleButton = () => {
      if (cancelled || !window.google?.accounts?.id || !gisContainerRef.current) return
      if (gisInitializedClientId !== GOOGLE_CLIENT_ID) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (res) => {
            latestGoogleCredentialHandler?.(res.credential)
          },
        })
        gisInitializedClientId = GOOGLE_CLIENT_ID
      }
      gisContainerRef.current.innerHTML = ''
      const width = Math.min(340, Math.max(240, gisContainerRef.current.clientWidth || 300))
      window.google.accounts.id.renderButton(gisContainerRef.current, {
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        width,
      })
      setGisReady(true)
    }

    if (window.google?.accounts?.id) {
      renderGoogleButton()
      return
    }

    const existing = document.getElementById('google-gsi-client') as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', renderGoogleButton)
      return () => {
        cancelled = true
        existing.removeEventListener('load', renderGoogleButton)
      }
    }

    const script = document.createElement('script')
    script.id = 'google-gsi-client'
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.defer = true
    script.onload = renderGoogleButton
    script.onerror = () => {
      if (!cancelled) {
        setError('Could not load Google Sign-In. Check your connection and refresh.')
      }
    }
    document.head.appendChild(script)

    return () => {
      cancelled = true
    }
  }, [handleCredential])

  const handleFallbackClick = () => {
    if (!GOOGLE_CLIENT_ID) {
      setError(
        'Google sign-in is not configured yet. Add NEXT_PUBLIC_GOOGLE_CLIENT_ID to frontend/.env.local and GOOGLE_CLIENT_ID to backend/.env.',
      )
      return
    }
    setError('Google Sign-In is still loading. Please try again in a moment.')
  }

  return (
    <div className="flex min-h-dvh flex-col bg-kb-bg text-kb-text">
      <header className="border-b border-kb-border bg-kb-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center justify-between gap-2 px-4 py-3">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-kb-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Link>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-tight text-kb-text">
              <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <rect width="32" height="32" rx="8" fill="#1677C8" />
                <circle cx="16" cy="16" r="8" stroke="#FFFFFF" strokeWidth="2" />
                <path d="M11 11C14 14 14 18 11 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
                <path d="M21 11C18 14 18 18 21 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
              </svg>
              Krikbuzz <span className="text-kb-primary">Live</span>
            </span>
            <ThemeToggle className="!min-h-[34px] !min-w-[34px]" />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8"
      >
        <div className="rounded-2xl border border-kb-border bg-kb-card p-6 text-center shadow-sm">
          <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-kb-surface">
            <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#1677C8" />
              <circle cx="16" cy="16" r="8" stroke="#FFFFFF" strokeWidth="2" />
              <path d="M11 11C14 14 14 18 11 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
              <path d="M21 11C18 14 18 18 21 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <h1 className="text-xl font-extrabold text-kb-text">Continue to Krikbuzz Live</h1>
          <p className="mt-1.5 text-sm text-kb-muted">
            Use your Google account to predict overs, join fan chat, and ask the match.
          </p>

          <div className="mt-6 flex flex-col items-center gap-3">
            {/* Official Google Identity Services button mounts here when GOOGLE_CLIENT_ID is set */}
            {GOOGLE_CLIENT_ID ? (
              <div
                ref={gisContainerRef}
                className="flex min-h-[44px] w-full justify-center"
                data-testid="google-signin-container"
              />
            ) : null}

            {/* Accessible fallback button shown when Client ID isn't set or GIS hasn't mounted */}
            {!GOOGLE_CLIENT_ID || !gisReady ? (
              <button
                type="button"
                disabled={submitting}
                onClick={handleFallbackClick}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-3 rounded-lg border border-kb-border bg-kb-card px-4 py-2.5 text-sm font-semibold text-kb-text shadow-xs transition-colors hover:bg-kb-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kb-primary disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-5 w-5 animate-spin text-kb-primary" aria-hidden="true" />
                ) : (
                  <GoogleGlyph />
                )}
                <span>{submitting ? 'Signing in with Google…' : 'Continue with Google'}</span>
              </button>
            ) : null}

            {submitting && gisReady ? (
              <p className="inline-flex items-center gap-2 text-sm font-medium text-kb-muted" role="status">
                <Loader2 className="h-4 w-4 animate-spin text-kb-primary" aria-hidden="true" />
                Verifying your Google account…
              </p>
            ) : null}
          </div>

          <div className="my-5 flex items-center gap-3 text-xs font-medium text-kb-muted">
            <span className="h-px flex-1 bg-kb-border" aria-hidden="true" />
            <span>or continue with email</span>
            <span className="h-px flex-1 bg-kb-border" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-kb-surface p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login')
                setError(null)
              }}
              className={`min-h-[38px] rounded-md text-xs font-bold transition-colors ${
                mode === 'login' ? 'bg-kb-card text-kb-primary shadow-xs' : 'text-kb-muted'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => {
                setMode('signup')
                setError(null)
              }}
              className={`min-h-[38px] rounded-md text-xs font-bold transition-colors ${
                mode === 'signup' ? 'bg-kb-card text-kb-primary shadow-xs' : 'text-kb-muted'
              }`}
            >
              Sign up
            </button>
          </div>

          {mode === 'otp' ? (
            <div className="mt-4 space-y-3 text-left">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-kb-text">Login / Reset via Email OTP</h2>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login')
                    setOtpSent(false)
                    setOtpCode('')
                    setNewPassword('')
                    setOtpNotice(null)
                    setError(null)
                  }}
                  className="text-xs font-semibold text-kb-primary hover:underline"
                >
                  Back to Sign in
                </button>
              </div>

              {!otpSent ? (
                <form onSubmit={(e) => void handleOtpRequest(e)} className="space-y-3">
                  <div>
                    <label htmlFor="otp-email" className="mb-1 block text-xs font-semibold text-kb-text">
                      Registered Email
                    </label>
                    <input
                      id="otp-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="min-h-[42px] w-full rounded-lg border border-kb-border bg-kb-bg px-3 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] w-full rounded-lg bg-[#1677C8] text-sm font-bold text-white transition-colors hover:bg-[#125F9E] disabled:opacity-60"
                  >
                    {submitting ? 'Sending code…' : 'Send 6-digit OTP'}
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleOtpVerify(e)} className="space-y-3">
                  {otpNotice ? (
                    <p
                      role="status"
                      className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                    >
                      {otpNotice}
                    </p>
                  ) : null}
                  <div>
                    <label htmlFor="otp-code" className="mb-1 block text-xs font-semibold text-kb-text">
                      6-Digit OTP Code
                    </label>
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="min-h-[44px] w-full rounded-lg border border-kb-border bg-kb-bg px-3 text-center text-lg font-bold tracking-[0.4em] text-kb-text placeholder:tracking-normal placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="otp-new-password" className="mb-1 block text-xs font-semibold text-kb-text">
                      New Password <span className="font-normal text-kb-muted">(optional, 8+ chars)</span>
                    </label>
                    <input
                      id="otp-new-password"
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                      placeholder="Leave blank to just sign in"
                      className="min-h-[42px] w-full rounded-lg border border-kb-border bg-kb-bg px-3 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting || otpCode.length !== 6}
                    className="min-h-[44px] w-full rounded-lg bg-[#1677C8] text-sm font-bold text-white transition-colors hover:bg-[#125F9E] disabled:opacity-60"
                  >
                    {submitting ? 'Verifying…' : 'Verify OTP & Sign in'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setOtpSent(false)
                      setOtpCode('')
                      setError(null)
                    }}
                    className="w-full text-center text-xs font-semibold text-kb-muted hover:text-kb-primary"
                  >
                    Resend / change email
                  </button>
                </form>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleEmailSubmit(e)} className="mt-4 space-y-3 text-left">
              {mode === 'signup' ? (
                <div>
                  <label htmlFor="auth-name" className="mb-1 block text-xs font-semibold text-kb-text">
                    Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="Your name"
                    className="min-h-[42px] w-full rounded-lg border border-kb-border bg-kb-bg px-3 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
                  />
                </div>
              ) : null}

              <div>
                <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-kb-text">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="min-h-[42px] w-full rounded-lg border border-kb-border bg-kb-bg px-3 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="mb-1 block text-xs font-semibold text-kb-text">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={mode === 'signup' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder={mode === 'signup' ? 'At least 8 characters' : '••••••••'}
                  className="min-h-[42px] w-full rounded-lg border border-kb-border bg-kb-bg px-3 text-sm text-kb-text placeholder:text-kb-muted focus:border-kb-primary focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[44px] w-full rounded-lg bg-[#1677C8] text-sm font-bold text-white transition-colors hover:bg-[#125F9E] disabled:opacity-60"
              >
                {submitting
                  ? 'Please wait…'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Sign in with Email'}
              </button>

              {mode === 'login' ? (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('otp')
                      setError(null)
                      setOtpSent(false)
                      setOtpNotice(null)
                    }}
                    className="text-xs font-semibold text-kb-primary hover:underline"
                  >
                    Forgot password? Login with Email OTP
                  </button>
                </div>
              ) : null}
            </form>
          )}

          {error ? (
            <div
              role="alert"
              className="mt-4 flex w-full items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-left text-sm text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700 dark:text-red-300" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <p className="mt-5 text-xs text-kb-muted">
            Signed in with Google earlier? Use Continue with Google above. New accounts start as
            fans, and anonymous viewers can always watch the live match.
          </p>
        </div>
      </main>
    </div>
  )
}
