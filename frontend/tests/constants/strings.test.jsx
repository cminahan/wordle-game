// Checks that every string in src/constants/strings.js shows up on screen exactly as
// written (or, for the API errors, is the message the player gets).
//
// The tests read strings through `S`, a wrapper around STRINGS that records which
// ones were used. The last test fails if any string was never checked, so adding a
// string to strings.js without a test here breaks the build.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../../src/App'
import { api, ApiError } from '../../src/api/api'
import Board from '../../src/components/Board'
import HowToPlay from '../../src/components/HowToPlay'
import Keyboard from '../../src/components/Keyboard'
import NewGameDialog from '../../src/components/NewGameDialog'
import { STRINGS } from '../../src/constants/strings'
import { makeGame } from '../fixtures'

// The real api module is needed for the "API errors" tests, so App's calls are
// replaced one by one with vi.spyOn below instead of mocking the whole module.

const used = new Set()

/**
 * Wraps a strings object so reading a value records its path, e.g. "header.newGame".
 * @param {object} obj - Part of STRINGS.
 * @param {string} [prefix=''] - Path of `obj` inside STRINGS.
 * @returns {object} Same values, read through a recording Proxy.
 */
function track(obj, prefix = '') {
  return new Proxy(obj, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver)
      // Ignore inherited things like Array.prototype.map.
      if (typeof key !== 'string' || !Object.hasOwn(target, key)) return value
      const path = prefix + key
      if (value !== null && typeof value === 'object') return track(value, `${path}.`)
      used.add(path)
      return value
    },
  })
}

/**
 * Lists the path of every value in a strings object.
 * @param {object} obj - Part of STRINGS.
 * @param {string} [prefix=''] - Path of `obj` inside STRINGS.
 * @returns {string[]} E.g. ["app.title", "app.loading", ...].
 */
function allPaths(obj, prefix = '') {
  return Object.entries(obj).flatMap(([key, value]) =>
    value !== null && typeof value === 'object' ? allPaths(value, `${prefix}${key}.`) : [prefix + key],
  )
}

const S = track(STRINGS)

/**
 * Makes the App's backend calls succeed with a fresh 5-letter game by default.
 */
function fakeBackend() {
  vi.spyOn(api, 'createGame').mockResolvedValue(makeGame())
  vi.spyOn(api, 'getGame').mockResolvedValue(makeGame())
  vi.spyOn(api, 'deleteGame').mockResolvedValue(null)
  vi.spyOn(api, 'submitGuess').mockResolvedValue(makeGame())
}

/**
 * Renders the app and waits for its first game.
 * @returns {Promise<ReturnType<typeof userEvent.setup>>} A user to type and click with.
 */
async function renderApp() {
  render(<App />)
  await screen.findAllByRole('row')
  return userEvent.setup()
}

describe('app screens', () => {
  beforeEach(fakeBackend)

  it('loading', () => {
    api.createGame.mockReturnValue(new Promise(() => {})) // never finishes
    render(<App />)
    expect(screen.getByText(S.app.loading)).toBeInTheDocument()
  })

  it('header', async () => {
    await renderApp()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(S.app.title)
    const help = screen.getByRole('button', { name: S.header.howToPlay })
    expect(help).toHaveAttribute('title', S.header.howToPlay)
    expect(help.textContent).toBe(S.header.howToPlayIcon)
    expect(screen.getByRole('button', { name: S.header.newGame }).textContent).toBe(S.header.newGame)
  })

  it('backend unreachable', async () => {
    api.createGame.mockRejectedValue(new ApiError('Server down', 0))
    render(<App />)
    const alert = await screen.findByRole('alert')
    const [message, hint] = alert.querySelectorAll('p')
    expect(message.textContent).toBe('Server down')
    expect(hint.textContent).toBe(S.fatal.hintBefore + S.fatal.hintCommand + S.fatal.hintAfter)
    expect(hint.querySelector('code').textContent).toBe(S.fatal.hintCommand)
    expect(within(alert).getByRole('button').textContent).toBe(S.app.retry)
  })

  it('guess too short', async () => {
    const user = await renderApp()
    await user.keyboard('cra{Enter}')
    expect(await screen.findByText(S.app.notEnoughLetters)).toBeInTheDocument()
  })

  it('won banner', async () => {
    api.submitGuess.mockResolvedValue(makeGame({ guesses: [['crane', 'ccccc']], status: 'won', answer: 'crane' }))
    const user = await renderApp()
    await user.keyboard('crane{Enter}')
    const banner = await screen.findByRole('status')
    expect(banner.querySelector('p').textContent).toBe(`${S.result.wonTitle} ${S.result.wonBody(1, 6)}`)
    expect(banner.querySelector('strong').textContent).toBe(S.result.wonTitle)
    expect(within(banner).getByRole('button').textContent).toBe(S.result.playAgain)
  })

  it('lost banner', async () => {
    const wrong = (n) => Array.from({ length: n }, () => ['vivid', 'aaaaa'])
    api.createGame.mockResolvedValue(makeGame({ guesses: wrong(5) }))
    api.submitGuess.mockResolvedValue(makeGame({ guesses: wrong(6), status: 'lost', answer: 'sunny' }))
    const user = await renderApp()
    await user.keyboard('vivid{Enter}')
    const banner = await screen.findByRole('status')
    expect(banner.querySelector('p').textContent).toBe(
      `${S.result.lostTitle} ${S.result.lostBodyBefore} sunny${S.result.lostBodyAfter}`,
    )
    expect(banner.querySelector('strong').textContent).toBe(S.result.lostTitle)
  })
})

describe('board', () => {
  it('labels the grid, empty tiles and each tile color', () => {
    render(<Board game={makeGame({ guesses: [['crane', 'cpaaa']] })} input="" revealRow={null} shakeCount={0} />)
    expect(screen.getByRole('grid', { name: S.board.label })).toBeInTheDocument()
    expect(screen.getAllByRole('gridcell', { name: S.board.emptyTile }).length).toBeGreaterThan(0)
    expect(screen.getByRole('gridcell', { name: `C ${S.status.correct}` })).toBeInTheDocument()
    expect(screen.getByRole('gridcell', { name: `R ${S.status.present}` })).toBeInTheDocument()
    expect(screen.getByRole('gridcell', { name: `A ${S.status.absent}` })).toBeInTheDocument()
  })
})

describe('on-screen keyboard', () => {
  it('labels the keyboard, Enter and Backspace', () => {
    render(<Keyboard statuses={{}} onKey={() => {}} disabled={false} />)
    expect(screen.getByLabelText(S.keyboard.label)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: S.keyboard.enter }).textContent).toBe(S.keyboard.enter)
    expect(screen.getByRole('button', { name: S.keyboard.backspaceLabel }).textContent).toBe(S.keyboard.backspaceIcon)
  })
})

describe('New game pop-up', () => {
  it('shows its title, question, hint and buttons', () => {
    render(<NewGameDialog initialLength={6} busy={false} onConfirm={() => {}} onCancel={() => {}} />)
    const dialog = screen.getByRole('dialog', { name: S.newGame.title })
    expect(within(dialog).getByRole('radiogroup', { name: S.newGame.question })).toBeInTheDocument()
    expect(within(dialog).getByText(S.newGame.hint(6, 7))).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: S.newGame.cancel })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: S.newGame.start })).toBeInTheDocument()
    // The × button comes from Modal, shared by every pop-up.
    expect(within(dialog).getByRole('button', { name: S.modal.close }).textContent).toBe(S.modal.closeIcon)
  })
})

describe('How to play pop-up', () => {
  const T = S.howToPlay

  /** Renders the pop-up for a 7-letter game and returns it. */
  function renderHelp() {
    render(<HowToPlay wordLength={7} onClose={() => {}} />)
    return screen.getByRole('dialog', { name: T.title })
  }

  it('paragraphs, in order', () => {
    const dialog = renderHelp()
    const texts = [...dialog.querySelectorAll('p')].map((p) => p.textContent)
    expect(texts).toEqual([
      T.introStart + T.introLetters + T.introMiddle + T.introGuesses + T.introEnd(7, 8),
      ...T.examples.map((ex) => `${ex.name} ${ex.text}`),
    ])
    const bold = [...dialog.querySelector('p').querySelectorAll('strong')].map((s) => s.textContent)
    expect(bold).toEqual([T.introLetters, T.introGuesses])
  })

  it('list items and headings, in order', () => {
    const dialog = renderHelp()
    expect([...dialog.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      ...T.rules,
      T.controlsTyping,
      T.controlsNewGameName + T.controlsNewGameText,
    ])
    expect(within(dialog).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      T.colorsHeading,
      T.controlsHeading,
    ])
  })

  it('one example tile row per color, with its word and label', () => {
    const dialog = renderHelp()
    const rows = within(dialog).getAllByRole('img')
    expect(rows).toHaveLength(T.examples.length)
    T.examples.forEach(({ word, index, status }, i) => {
      const label = T.exampleLabel(word.toUpperCase(), word[index].toUpperCase(), S.status[status])
      expect(rows[i]).toHaveAccessibleName(label)
      expect(rows[i].textContent).toBe(word)
      expect(rows[i].children[index]).toHaveClass(status)
    })
  })
})

describe('API errors', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    return () => vi.unstubAllGlobals()
  })

  /**
   * Makes the next fetch fail with this status and JSON body, and returns the
   * message of the error the API client throws.
   * @param {number} status - HTTP status code.
   * @param {any} body - JSON body.
   */
  async function messageFor(status, body) {
    fetch.mockResolvedValueOnce({ ok: false, status, json: async () => body })
    return api.getGame('game-1').catch((e) => e.message)
  }

  it('server unreachable', async () => {
    fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    expect(await api.getGame('game-1').catch((e) => e.message)).toBe(S.api.unreachable)
  })

  it('bad guess characters', async () => {
    expect(await messageFor(422, { detail: [{ loc: ['body', 'guess'] }] })).toBe(S.api.lettersOnly)
  })

  it('other validation error with no message', async () => {
    expect(await messageFor(422, { detail: [{ loc: ['body', 'word_length'] }] })).toBe(S.api.invalidRequest)
  })

  it('error with no readable body', async () => {
    expect(await messageFor(500, null)).toBe(S.api.requestFailed(500))
  })
})

// Must stay last: it checks what the tests above used.
it('every string in strings.js is checked by a test above', () => {
  const unchecked = allPaths(STRINGS).filter((path) => !used.has(path))
  expect(unchecked).toEqual([])
})
