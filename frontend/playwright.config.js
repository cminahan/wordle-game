import { defineConfig, devices } from '@playwright/test'

// End-to-end tests: a real browser plays the real app against a real (test) backend.
// Run with `npm run test:e2e`. Docker Desktop must be running.

const FRONTEND_PORT = 5175 // not 5173, so a normal `npm run dev` can keep running
const E2E_BACKEND = 'http://localhost:8001' // see docker-compose.e2e.yml

export default defineConfig({
  testDir: './e2e',
  // Starts the test backend in Docker before the tests and removes it afterwards.
  globalSetup: './e2e/global-setup.js',
  globalTeardown: './e2e/global-teardown.js',
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${FRONTEND_PORT}`,
    // On a failure, keep a step-by-step recording (open with `npx playwright show-trace`).
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Its own Vite dev server, whose /api proxy points at the test backend.
  webServer: {
    command: `npx vite --port ${FRONTEND_PORT} --strictPort`,
    url: `http://localhost:${FRONTEND_PORT}`,
    reuseExistingServer: false,
    env: { API_PROXY_TARGET: E2E_BACKEND },
  },
})
