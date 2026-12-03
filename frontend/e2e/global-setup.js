import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

/** Path to docker-compose.e2e.yml at the project root. */
export const COMPOSE_FILE = fileURLToPath(new URL('../../docker-compose.e2e.yml', import.meta.url))

const HEALTH_URL = 'http://localhost:8001/health'

/**
 * Runs before all end-to-end tests: builds and starts a fresh test backend in Docker,
 * then waits until it answers. Each run starts with an empty database.
 * @throws {Error} If Docker isn't available or the backend doesn't start within 60 s.
 */
export default async function globalSetup() {
  try {
    execSync(`docker compose -f "${COMPOSE_FILE}" up -d --build --force-recreate`, { stdio: 'inherit' })
  } catch {
    throw new Error('Could not start the test backend. Is Docker Desktop running?')
  }

  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    try {
      if ((await fetch(HEALTH_URL)).ok) return
    } catch {
      // Not accepting connections yet; try again shortly.
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`The test backend did not become healthy at ${HEALTH_URL} within 60 s.`)
}
