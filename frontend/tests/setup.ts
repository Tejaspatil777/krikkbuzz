import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'

// Provide NEXT_PUBLIC_API_URL default in tests unless overridden
if (!process.env.NEXT_PUBLIC_API_URL) {
  process.env.NEXT_PUBLIC_API_URL = 'http://localhost:4000'
}

// Clear mocks and localStorage safely between tests
afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
})
