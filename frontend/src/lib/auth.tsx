'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { AuthResponse, UserDto } from './types'

const STORAGE_KEY = 'krikbuzz_auth'

interface AuthContextValue {
  token: string | null
  user: UserDto | null
  isHydrated: boolean
  setSession: (auth: AuthResponse) => void
  clearSession: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function readStoredAuth(): AuthResponse | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AuthResponse>
    if (
      typeof parsed?.token === 'string' &&
      parsed.token.length > 0 &&
      parsed.user &&
      typeof parsed.user.id === 'string' &&
      typeof parsed.user.role === 'string'
    ) {
      return parsed as AuthResponse
    }
    return null
  } catch {
    return null
  }
}

function writeStoredAuth(auth: AuthResponse | null): void {
  if (typeof window === 'undefined') return
  try {
    if (auth) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
    } else {
      window.localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<UserDto | null>(null)
  const [isHydrated, setIsHydrated] = useState(false)

  useEffect(() => {
    const stored = readStoredAuth()
    if (stored) {
      setToken(stored.token)
      setUser(stored.user)
    }
    setIsHydrated(true)
  }, [])

  const setSession = useCallback((auth: AuthResponse) => {
    setToken(auth.token)
    setUser(auth.user)
    writeStoredAuth(auth)
  }, [])

  const clearSession = useCallback(() => {
    setToken(null)
    setUser(null)
    writeStoredAuth(null)
  }, [])

  return (
    <AuthContext.Provider value={{ token, user, isHydrated, setSession, clearSession }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider')
  }
  return ctx
}
