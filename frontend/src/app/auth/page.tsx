'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquare,
  Radio,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react'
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
    <div className="relative flex min-h-dvh flex-col bg-slate-50 text-kb-text dark:bg-[#0b1220]">
      {/* Subtle ambient background accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -top-32 right-0 h-80 w-80 rounded-full bg-sky-200/40 blur-3xl dark:bg-sky-900/20" />
        <div className="absolute bottom-0 left-0 h-72 w-72 rounded-full bg-blue-100/50 blur-3xl dark:bg-indigo-950/30" />
      </div>

      {/* Minimal top bar */}
      <header className="border-b border-slate-200/70 bg-white/80 backdrop-blur-md dark:border-white/10 dark:bg-[#0f172a]/80">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Home
          </Link>
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-2 text-sm font-extrabold tracking-tight text-slate-900 dark:text-white">
              <svg width="22" height="22" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <rect width="32" height="32" rx="8" fill="#1677C8" />
                <circle cx="16" cy="16" r="8" stroke="#FFFFFF" strokeWidth="2" />
                <path d="M11 11C14 14 14 18 11 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
                <path d="M21 11C18 14 18 18 21 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
              </svg>
              <span>
                Krikbuzz <span className="text-[#1677C8] dark:text-sky-400">Live</span>
              </span>
            </span>
            <ThemeToggle className="!min-h-[36px] !min-w-[36px]" />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-4 py-6 sm:px-6 sm:py-10"
      >
        <div className="grid w-full overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_20px_60px_-24px_rgba(15,23,42,0.16)] lg:grid-cols-12 dark:border-white/10 dark:bg-[#111c2e] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.6)]">
          {/* Left editorial brand panel (desktop) */}
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0b2545] via-[#133b6e] to-[#0e5aa7] p-9 text-white lg:col-span-5 lg:flex">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-sky-300/20 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-cyan-300/15 blur-3xl"
            />

            <div className="relative">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-sky-100 backdrop-blur-sm">
                <Radio className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                Live Match Centre
              </div>

              <h2 className="mt-6 text-3xl font-extrabold leading-tight tracking-tight">
                Every ball,
                <br />
                under a second.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-sky-100/85">
                Follow live scores, lock over predictions before the first delivery, join moderated
                fan chat, and ask grounded match questions.
              </p>

              <ul className="mt-8 space-y-4">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20">
                    <Trophy className="h-4 w-4 text-sky-200" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold">Over Predictions & Table</p>
                    <p className="text-xs text-sky-100/75">
                      Pick run buckets and climb the live leaderboard.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20">
                    <MessageSquare className="h-4 w-4 text-sky-200" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold">Realtime Fan Chat</p>
                    <p className="text-xs text-sky-100/75">
                      Rate-limited, moderated conversations with fellow fans.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/12 ring-1 ring-white/20">
                    <Sparkles className="h-4 w-4 text-sky-200" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold">Grounded Ask AI</p>
                    <p className="text-xs text-sky-100/75">
                      Every stat comes directly from persisted match data.
                    </p>
                  </div>
                </li>
              </ul>
            </div>

            <div className="relative mt-10 flex items-center gap-2 border-t border-white/15 pt-5 text-xs text-sky-100/80">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span>Protected with Argon2id hashing, JWT & 6-digit Email OTP.</span>
            </div>
          </aside>

          {/* Right auth form panel */}
          <section className="flex items-center justify-center p-5 sm:p-8 lg:col-span-7 lg:p-11">
            <div className="w-full max-w-[400px]">
              <div className="text-left">
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 ring-1 ring-sky-100 lg:hidden dark:bg-sky-500/15 dark:ring-sky-400/20">
                  <svg width="24" height="24" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                    <rect width="32" height="32" rx="8" fill="#1677C8" />
                    <circle cx="16" cy="16" r="8" stroke="#FFFFFF" strokeWidth="2" />
                    <path d="M11 11C14 14 14 18 11 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
                    <path d="M21 11C18 14 18 18 21 21" stroke="#65B9F4" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </div>
                <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  {mode === 'signup'
                    ? 'Create your account'
                    : mode === 'otp'
                      ? 'Login or reset with OTP'
                      : 'Welcome back'}
                </h1>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  {mode === 'signup'
                    ? 'Join free to predict overs, chat live, and ask the match.'
                    : mode === 'otp'
                      ? 'We will email a one-time 6-digit code to your registered address.'
                      : 'Sign in with Google or your email to join the live match centre.'}
                </p>
              </div>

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
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677C8] disabled:opacity-60 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                  >
                    {submitting ? (
                      <Loader2 className="h-5 w-5 animate-spin text-[#1677C8]" aria-hidden="true" />
                    ) : (
                      <GoogleGlyph />
                    )}
                    <span>{submitting ? 'Signing in with Google…' : 'Continue with Google'}</span>
                  </button>
                ) : null}

                {submitting && gisReady ? (
                  <p className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400" role="status">
                    <Loader2 className="h-4 w-4 animate-spin text-[#1677C8]" aria-hidden="true" />
                    Verifying your Google account…
                  </p>
                ) : null}
              </div>

              <div className="my-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" aria-hidden="true" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" aria-hidden="true" />
              </div>

              {/* Segmented mode tabs */}
              <div
                className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/90 p-1 dark:border-white/10 dark:bg-white/5"
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => {
                    setMode('login')
                    setError(null)
                  }}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-all ${
                    mode === 'login'
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70 dark:bg-[#1a2942] dark:text-white dark:ring-white/10'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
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
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-all ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200/70 dark:bg-[#1a2942] dark:text-white dark:ring-white/10'
                      : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Sign up
                </button>
              </div>

              {mode === 'otp' ? (
                <div className="mt-5 space-y-4 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Login / Reset via Email OTP
                    </h2>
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
                      className="text-xs font-semibold text-[#1677C8] hover:underline dark:text-sky-400"
                    >
                      Back to Sign in
                    </button>
                  </div>

                  {!otpSent ? (
                    <form onSubmit={(e) => void handleOtpRequest(e)} className="space-y-4">
                      <div>
                        <label
                          htmlFor="otp-email"
                          className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Registered Email
                        </label>
                        <div className="relative">
                          <Mail
                            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                            aria-hidden="true"
                          />
                          <input
                            id="otp-email"
                            type="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            autoComplete="email"
                            placeholder="you@example.com"
                            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#1677C8] focus:bg-white focus:ring-4 focus:ring-[#1677C8]/12 focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white dark:focus:bg-[#0f1a2d]"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1677C8] text-sm font-bold text-white shadow-sm transition hover:bg-[#125F9E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677C8] disabled:opacity-60"
                      >
                        {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                        {submitting ? 'Sending code…' : 'Send 6-digit OTP'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={(e) => void handleOtpVerify(e)} className="space-y-4">
                      {otpNotice ? (
                        <p
                          role="status"
                          className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium leading-relaxed text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200"
                        >
                          {otpNotice}
                        </p>
                      ) : null}
                      <div>
                        <label
                          htmlFor="otp-code"
                          className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          6-Digit OTP Code
                        </label>
                        <div className="relative">
                          <KeyRound
                            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                            aria-hidden="true"
                          />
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
                            className="min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3.5 pl-10 text-center text-lg font-extrabold tracking-[0.45em] text-slate-900 placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 transition focus:border-[#1677C8] focus:bg-white focus:ring-4 focus:ring-[#1677C8]/12 focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white dark:focus:bg-[#0f1a2d]"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor="otp-new-password"
                          className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          New Password{' '}
                          <span className="font-normal text-slate-400">(optional, 8+ chars)</span>
                        </label>
                        <div className="relative">
                          <Lock
                            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                            aria-hidden="true"
                          />
                          <input
                            id="otp-new-password"
                            type="password"
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            autoComplete="new-password"
                            placeholder="Leave blank to just sign in"
                            className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#1677C8] focus:bg-white focus:ring-4 focus:ring-[#1677C8]/12 focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white dark:focus:bg-[#0f1a2d]"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={submitting || otpCode.length !== 6}
                        className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1677C8] text-sm font-bold text-white shadow-sm transition hover:bg-[#125F9E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677C8] disabled:opacity-60"
                      >
                        {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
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
                        className="w-full py-1 text-center text-xs font-semibold text-slate-500 transition hover:text-[#1677C8] dark:text-slate-400 dark:hover:text-sky-400"
                      >
                        Resend / change email
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                <form onSubmit={(e) => void handleEmailSubmit(e)} className="mt-5 space-y-4 text-left">
                  {mode === 'signup' ? (
                    <div>
                      <label
                        htmlFor="auth-name"
                        className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Name
                      </label>
                      <div className="relative">
                        <User
                          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                          aria-hidden="true"
                        />
                        <input
                          id="auth-name"
                          type="text"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          autoComplete="name"
                          placeholder="Your name"
                          className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#1677C8] focus:bg-white focus:ring-4 focus:ring-[#1677C8]/12 focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white dark:focus:bg-[#0f1a2d]"
                        />
                      </div>
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Email
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        placeholder="you@example.com"
                        className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#1677C8] focus:bg-white focus:ring-4 focus:ring-[#1677C8]/12 focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white dark:focus:bg-[#0f1a2d]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Password
                      </label>
                      {mode === 'login' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('otp')
                            setError(null)
                            setOtpSent(false)
                            setOtpNotice(null)
                          }}
                          className="text-xs font-semibold text-[#1677C8] hover:underline dark:text-sky-400"
                        >
                          Forgot password? Login with Email OTP
                        </button>
                      ) : null}
                    </div>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-password"
                        type="password"
                        required
                        minLength={mode === 'signup' ? 8 : 1}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        placeholder={mode === 'signup' ? 'At least 8 characters' : '••••••••'}
                        className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3.5 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#1677C8] focus:bg-white focus:ring-4 focus:ring-[#1677C8]/12 focus:outline-none dark:border-white/15 dark:bg-white/5 dark:text-white dark:focus:bg-[#0f1a2d]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1677C8] text-sm font-bold text-white shadow-sm transition hover:bg-[#125F9E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1677C8] disabled:opacity-60"
                  >
                    {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                    {submitting
                      ? 'Please wait…'
                      : mode === 'signup'
                        ? 'Create account'
                        : 'Sign in with Email'}
                  </button>
                </form>
              )}

              {error ? (
                <div
                  role="alert"
                  className="mt-4 flex w-full items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-left text-xs font-medium leading-relaxed text-red-900 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-200"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              ) : null}

              <p className="mt-6 border-t border-slate-100 pt-4 text-center text-[11px] leading-relaxed text-slate-500 dark:border-white/10 dark:text-slate-400">
                Signed in with Google earlier? Use Continue with Google above. New accounts start as
                fans, and anonymous viewers can always watch the live match.
              </p>
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
