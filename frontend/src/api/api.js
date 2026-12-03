import { STRINGS } from '../constants/strings'

// '/api' is forwarded to the backend by the Vite dev server (see vite.config.js).
// Set VITE_API_URL to call a backend directly instead.
const API_URL = import.meta.env.VITE_API_URL ?? '/api'

/**
 * Error thrown by every API call that fails, carrying a message that's safe to show
 * the player.
 * @param {string} message - Human-readable description, e.g. "Not in word list".
 * @param {number} status - HTTP status code, or 0 if the server couldn't be reached.
 */
export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

/**
 * Turns an error response from the backend into a short message for the player.
 * @param {object|null} body - The parsed JSON error body, or null if it wasn't JSON.
 * @param {number} status - The HTTP status code.
 * @returns {string} The message to display.
 */
function errorMessage(body, status) {
  const detail = body?.detail
  if (typeof detail === 'string') return detail
  // FastAPI schema validation errors come back as a list.
  if (Array.isArray(detail)) {
    const field = detail[0]?.loc?.at(-1)
    if (field === 'guess') return STRINGS.api.lettersOnly
    return detail[0]?.msg ?? STRINGS.api.invalidRequest
  }
  return STRINGS.api.requestFailed(status)
}

/**
 * Sends a request to the backend and returns the JSON response.
 * @param {string} path - API path starting with "/", e.g. "/games".
 * @param {object} [options]
 * @param {string} [options.method='GET'] - HTTP method.
 * @param {object} [options.body] - Data to send as JSON.
 * @returns {Promise<any>} The parsed JSON response.
 * @throws {ApiError} If the server can't be reached or returns an error status.
 */
async function request(path, { method = 'GET', body } = {}) {
  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(STRINGS.api.unreachable, 0)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(errorMessage(data, res.status), res.status)
  return data
}

/**
 * The backend's game endpoints. Every function returns a Promise of game state
 * (see "Game state" in the README) and throws ApiError on failure.
 */
export const api = {
  /**
   * Starts a new game.
   * @param {number} wordLength - Letters in the answer, 5 to 8.
   */
  createGame: (wordLength) =>
    request('/games', { method: 'POST', body: { word_length: wordLength } }),

  /**
   * Loads one game.
   * @param {string} id - The game's id.
   */
  getGame: (id) => request(`/games/${encodeURIComponent(id)}`),

  /**
   * Permanently deletes a game and its guesses (used for the game a browser is leaving).
   * @param {string} id - The game's id.
   * @returns {Promise<null>} Resolves once deleted (the backend sends no body).
   */
  deleteGame: (id) => request(`/games/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /**
   * Submits a guess.
   * @param {string} id - The game's id.
   * @param {string} guess - The guessed word.
   * @returns {Promise<object>} The updated game, with the new guess last.
   */
  submitGuess: (id, guess) =>
    request(`/games/${encodeURIComponent(id)}/guesses`, { method: 'POST', body: { guess } }),
}
