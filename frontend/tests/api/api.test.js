import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api } from '../../src/api/api'
import { STRINGS } from '../../src/constants/strings'
import { makeGame } from '../fixtures'

/**
 * Makes the fake `fetch` answer the next request with this response.
 * @param {number} status - HTTP status code.
 * @param {any} body - JSON body to return.
 */
function respondWith(status, body) {
  fetch.mockResolvedValueOnce({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  })
}

/**
 * Runs a request that should fail and returns the ApiError it threw.
 * @param {Promise<any>} promise - The API call.
 * @returns {Promise<ApiError>}
 */
async function errorFrom(promise) {
  try {
    await promise
  } catch (e) {
    return e
  }
  throw new Error('expected the request to fail')
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn())
  return () => vi.unstubAllGlobals()
})

describe('requests', () => {
  it('createGame POSTs the word length to /api/games', async () => {
    const game = makeGame({ word_length: 7 })
    respondWith(201, game)

    await expect(api.createGame(7)).resolves.toEqual(game)
    expect(fetch).toHaveBeenCalledWith('/api/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word_length: 7 }),
    })
  })

  it('submitGuess POSTs the guess to the game, with the id URL-encoded', async () => {
    respondWith(201, makeGame())
    await api.submitGuess('a/b', 'crane')
    expect(fetch).toHaveBeenCalledWith('/api/games/a%2Fb/guesses', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ guess: 'crane' }),
    }))
  })

  it('getGame sends a GET with no body', async () => {
    respondWith(200, makeGame())
    await api.getGame('game-1')
    expect(fetch).toHaveBeenCalledWith('/api/games/game-1', expect.objectContaining({ method: 'GET', body: undefined }))
  })
})

describe('deleteGame', () => {
  it('sends a DELETE and accepts the empty 204 response', async () => {
    fetch.mockResolvedValueOnce({ ok: true, status: 204, json: async () => { throw new SyntaxError('no body') } })
    await expect(api.deleteGame('game-1')).resolves.toBeNull()
    expect(fetch).toHaveBeenCalledWith('/api/games/game-1', expect.objectContaining({ method: 'DELETE', body: undefined }))
  })
})

describe('errors', () => {
  it('passes the backend\'s message through', async () => {
    respondWith(422, { detail: 'Not in word list' })
    const err = await errorFrom(api.submitGuess('game-1', 'abcde'))
    expect(err).toBeInstanceOf(ApiError)
    expect(err.message).toBe('Not in word list')
    expect(err.status).toBe(422)
  })

  it('turns a FastAPI validation error on the guess into a short message', async () => {
    respondWith(422, { detail: [{ loc: ['body', 'guess'], msg: 'String should match pattern' }] })
    const err = await errorFrom(api.submitGuess('game-1', 'cr4ne'))
    expect(err.message).toBe(STRINGS.api.lettersOnly)
  })

  it('falls back to the status code when the body is not JSON', async () => {
    fetch.mockResolvedValueOnce({ ok: false, status: 500, json: async () => { throw new SyntaxError() } })
    const err = await errorFrom(api.getGame('game-1'))
    expect(err.message).toBe(STRINGS.api.requestFailed(500))
  })

  it('reports an unreachable server with status 0', async () => {
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const err = await errorFrom(api.createGame(5))
    expect(err.message).toBe(STRINGS.api.unreachable)
    expect(err.status).toBe(0)
  })
})
