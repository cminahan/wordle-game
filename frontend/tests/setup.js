// Shared test setup, not a test itself: runs before every test file
// (see `test.setupFiles` in vite.config.js).
import '@testing-library/jest-dom/vitest' // adds matchers like toBeInTheDocument()
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Start every test from a clean page, clean storage and real timers.
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
