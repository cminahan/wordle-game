import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // The browser calls /api/... on the frontend's own origin and Vite forwards it to
    // the backend. No cross-origin request means no CORS, whatever port Vite ends up on.
    // API_PROXY_TARGET lets the end-to-end tests point this at their own test backend.
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
  // Vitest: run tests in a simulated browser (jsdom), no real browser or backend needed.
  // All tests live in tests/, mirroring the layout of src/.
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.{js,jsx}'],
    setupFiles: './tests/setup.js',
  },
})
