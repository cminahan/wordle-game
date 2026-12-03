import { execSync } from 'node:child_process'
import { COMPOSE_FILE } from './global-setup.js'

/**
 * Runs after all end-to-end tests: stops and removes the test backend container,
 * which also throws away its database. The normal backend is not affected.
 */
export default async function globalTeardown() {
  execSync(`docker compose -f "${COMPOSE_FILE}" down`, { stdio: 'inherit' })
}
