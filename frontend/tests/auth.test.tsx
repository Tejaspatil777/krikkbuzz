import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AuthPage from '@/app/auth/page'
import { AuthProvider } from '@/lib/auth'
import { ThemeProvider } from '@/lib/theme'

const pushMock = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}))

describe('AuthPage (Google only)', () => {
  beforeEach(() => {
    pushMock.mockReset()
  })

  it('shows Continue with Google button and removes email/password sign in and sign up forms', () => {
    render(
      <ThemeProvider>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </ThemeProvider>,
    )

    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Log in' })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'Sign up' })).not.toBeInTheDocument()
  })

  it('shows clear configuration message when NEXT_PUBLIC_GOOGLE_CLIENT_ID is not set', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('NEXT_PUBLIC_GOOGLE_CLIENT_ID')
    })
  })
})
