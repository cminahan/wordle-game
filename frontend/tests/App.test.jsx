import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App'
import { ApiError, api } from '../src/api/api'
import { STRINGS } from '../src/constants/strings'
import { makeGame } from './fixtures'

// Replace the real backend calls with fakes each test controls. ApiError stays real.
vi.mock('../src/api/api', async (importOriginal) => ({
  ...(await importOriginal()),
  api: {
    createGame: vi.fn(),
    getGame: vi.fn(),
    deleteGame: vi.fn(),
    submitGuess: vi.fn(),
  },
}))

/**
 * Renders the app and waits until its first game is on screen.
 * @returns {ReturnType<typeof userEvent.setup>} A user to type and click with.
 */
async function renderApp() {
  render(<App />)
  await screen.findAllByRole('row')
  return userEvent.setup()
}

/**
 * Text of one board row, e.g. "crane" (empty tiles add nothing).
 * @param {number} index - Row number, 0 = top.
 */
function rowText(index) {
  return screen.getAllByRole('row').at(index).textContent
}

beforeEach(() => {
  // Forget calls and fake responses from the previous test, then set the defaults.
  vi.resetAllMocks()
  api.createGame.mockResolvedValue(makeGame())
  api.deleteGame.mockResolvedValue(null)
})

describe('loading', () => {
  it('starts a new 5-letter game on the first visit', async () => {
    await renderApp()
    expect(api.createGame).toHaveBeenCalledWith(5)
    expect(screen.getAllByRole('row')).toHaveLength(6)
  })

  it('resumes the game saved in this browser', async () => {
    localStorage.setItem('wordle.currentGameId', 'saved-1')
    api.getGame.mockResolvedValue(makeGame({ id: 'saved-1', word_length: 7, guesses: [['kitchen', 'apppapa']] }))

    await renderApp()

    expect(api.getGame).toHaveBeenCalledWith('saved-1')
    expect(api.createGame).not.toHaveBeenCalled()
    expect(rowText(0)).toBe('kitchen')
  })

  it.each(['won', 'lost'])('starts a fresh game, same length, if the saved one was %s', async (status) => {
    localStorage.setItem('wordle.currentGameId', 'done-1')
    api.getGame.mockResolvedValue(
      makeGame({ id: 'done-1', word_length: 7, guesses: [['kitchen', 'ccccccc']], status, answer: 'kitchen' }),
    )
    api.createGame.mockResolvedValue(makeGame({ id: 'fresh-1', word_length: 7 }))

    await renderApp()

    expect(api.createGame).toHaveBeenCalledWith(7)
    expect(rowText(0)).toBe('') // a fresh board, not the finished game
    expect(screen.queryByRole('status')).not.toBeInTheDocument() // no win/loss banner
    expect(localStorage.getItem('wordle.currentGameId')).toBe('fresh-1')
    expect(api.deleteGame).toHaveBeenCalledWith('done-1') // the finished game is cleaned up
  })

  it('starts a new game if the saved one no longer exists', async () => {
    localStorage.setItem('wordle.currentGameId', 'gone')
    api.getGame.mockRejectedValue(new ApiError('Game not found', 404))
    await renderApp()
    expect(api.createGame).toHaveBeenCalledWith(5)
  })

  it('explains what to do when the backend is down, and retries', async () => {
    api.createGame.mockRejectedValueOnce(new ApiError(STRINGS.api.unreachable, 0))
    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent(STRINGS.api.unreachable)
    expect(screen.getByRole('alert')).toHaveTextContent(STRINGS.fatal.hintCommand)

    await userEvent.setup().click(screen.getByRole('button', { name: STRINGS.app.retry }))
    expect(await screen.findAllByRole('row')).toHaveLength(6)
  })
})

describe('typing a guess', () => {
  it('physical keyboard: letters fill the row, Backspace removes one', async () => {
    const user = await renderApp()
    await user.keyboard('cranx{Backspace}e')
    expect(rowText(0)).toBe('crane')
  })

  it('on-screen keyboard works the same way', async () => {
    const user = await renderApp()
    for (const key of ['s', 'l', 'x', 'Backspace']) {
      await user.click(screen.getByRole('button', { name: key }))
    }
    expect(rowText(0)).toBe('sl')
  })

  it('stops at the word length', async () => {
    const user = await renderApp()
    await user.keyboard('cranes')
    expect(rowText(0)).toBe('crane')
  })
})

describe('submitting a guess', () => {
  it('sends the guess on Enter and shows the colored result', async () => {
    api.submitGuess.mockResolvedValue(makeGame({ guesses: [['crane', 'apaac']] }))
    const user = await renderApp()

    await user.keyboard('crane{Enter}')

    expect(api.submitGuess).toHaveBeenCalledWith('game-1', 'crane')
    const tiles = within(screen.getAllByRole('row').at(0)).getAllByRole('gridcell')
    await waitFor(() => expect(tiles[1]).toHaveClass('present'))
    expect(tiles[4]).toHaveClass('correct')
    expect(screen.getByRole('button', { name: `r ${STRINGS.status.present}` })).toBeInTheDocument()
    expect(rowText(1)).toBe('') // input cleared for the next guess
  })

  it('does not send a guess that is too short', async () => {
    const user = await renderApp()
    await user.keyboard('cra{Enter}')
    expect(api.submitGuess).not.toHaveBeenCalled()
    expect(await screen.findByText(STRINGS.app.notEnoughLetters)).toBeInTheDocument()
    expect(rowText(0)).toBe('cra') // kept so the player can finish it
  })

  it('shows the backend\'s reason when a guess is rejected', async () => {
    api.submitGuess.mockRejectedValue(new ApiError('Not in word list', 422))
    const user = await renderApp()

    await user.keyboard('abcde{Enter}')

    expect(await screen.findByText('Not in word list')).toBeInTheDocument()
    expect(rowText(0)).toBe('abcde') // still there to edit
  })
})

describe('end of game', () => {
  it('shows a win banner and disables the keyboard', async () => {
    api.submitGuess.mockResolvedValue(makeGame({ guesses: [['crane', 'ccccc']], status: 'won', answer: 'crane' }))
    const user = await renderApp()

    await user.keyboard('crane{Enter}')

    expect(await screen.findByText(STRINGS.result.wonBody(1, 6))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'q' })).toBeDisabled()
  })

  it('shows the answer after a loss', async () => {
    // Five wrong guesses so far; the sixth (last) one loses.
    const wrong = (n) => Array.from({ length: n }, () => ['vivid', 'aaaaa'])
    api.createGame.mockResolvedValue(makeGame({ guesses: wrong(5) }))
    api.submitGuess.mockResolvedValue(makeGame({ guesses: wrong(6), status: 'lost', answer: 'sunny' }))
    const user = await renderApp()

    await user.keyboard('vivid{Enter}')

    expect(await screen.findByRole('status')).toHaveTextContent(`${STRINGS.result.lostTitle} ${STRINGS.result.lostBodyBefore} sunny${STRINGS.result.lostBodyAfter}`)
  })

  it('"Play again" opens the New game pop-up', async () => {
    api.createGame
      .mockResolvedValueOnce(makeGame())
      .mockResolvedValueOnce(makeGame({ id: 'game-2', word_length: 8 }))
    api.submitGuess.mockResolvedValue(makeGame({ guesses: [['crane', 'ccccc']], status: 'won', answer: 'crane' }))
    const user = await renderApp()
    await user.keyboard('crane{Enter}')

    await user.click(screen.getByRole('button', { name: STRINGS.result.playAgain }))
    const dialog = screen.getByRole('dialog', { name: STRINGS.newGame.title })
    await user.click(within(dialog).getByRole('radio', { name: '8' }))
    await user.click(within(dialog).getByRole('button', { name: STRINGS.newGame.start }))

    expect(api.createGame).toHaveBeenCalledWith(8)
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(9))
  })
})

describe('New game pop-up', () => {
  it('shows only a New game button until it is clicked', async () => {
    const user = await renderApp()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: STRINGS.header.newGame }))

    const dialog = screen.getByRole('dialog', { name: STRINGS.newGame.title })
    // The current game's length is pre-selected.
    expect(within(dialog).getByRole('radio', { name: '5' })).toHaveAttribute('aria-checked', 'true')
    expect(within(dialog).getByText(STRINGS.newGame.hint(5, 6))).toBeInTheDocument()
  })

  it('Start game creates a game of the picked length, remembers it and closes', async () => {
    api.createGame.mockResolvedValueOnce(makeGame()).mockResolvedValueOnce(makeGame({ id: 'game-2', word_length: 6 }))
    const user = await renderApp()

    await user.click(screen.getByRole('button', { name: STRINGS.header.newGame }))
    await user.click(screen.getByRole('radio', { name: '6' }))
    expect(screen.getByText(STRINGS.newGame.hint(6, 7))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: STRINGS.newGame.start }))

    expect(api.createGame).toHaveBeenLastCalledWith(6)
    await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(7))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(localStorage.getItem('wordle.currentGameId')).toBe('game-2')
  })

  it.each([
    ['Cancel', (user) => user.click(screen.getByRole('button', { name: STRINGS.newGame.cancel }))],
    ['the × button', (user) => user.click(screen.getByRole('button', { name: STRINGS.modal.close }))],
    ['Escape', (user) => user.keyboard('{Escape}')],
  ])('%s closes it without starting a game', async (_, close) => {
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: STRINGS.header.newGame }))

    await close(user)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.createGame).toHaveBeenCalledTimes(1) // only the first-load game
    expect(screen.getByRole('button', { name: STRINGS.header.newGame })).toHaveFocus()
  })

  it('keyboard: number keys pick a length and Enter starts the game', async () => {
    api.createGame.mockResolvedValueOnce(makeGame()).mockResolvedValueOnce(makeGame({ id: 'game-2', word_length: 7 }))
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: STRINGS.header.newGame }))

    await user.keyboard('7{Enter}')

    expect(api.createGame).toHaveBeenLastCalledWith(7)
  })

  it('typing while it is open does not reach the board', async () => {
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: STRINGS.header.newGame }))
    await user.keyboard('abc')
    await user.click(screen.getByRole('button', { name: STRINGS.newGame.cancel }))
    expect(rowText(0)).toBe('')
  })
})

describe('header', () => {
  it('has How to play and New game buttons and a heading for screen readers', async () => {
    await renderApp()
    const header = screen.getByRole('banner')
    expect(within(header).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      STRINGS.header.howToPlay,
      STRINGS.header.newGame,
    ])
    expect(screen.getByRole('heading', { level: 1, name: STRINGS.app.title })).toHaveClass('visually-hidden')
  }) 

  it('players can start as many new games as they like', async () => {
    api.createGame
      .mockResolvedValueOnce(makeGame({ id: 'g1' }))
      .mockResolvedValueOnce(makeGame({ id: 'g2', word_length: 6 }))
      .mockResolvedValueOnce(makeGame({ id: 'g3', word_length: 8 }))
    const user = await renderApp()

    for (const n of ['6', '8']) {
      await user.click(screen.getByRole('button', { name: STRINGS.header.newGame }))
      await user.click(screen.getByRole('radio', { name: n }))
      await user.click(screen.getByRole('button', { name: STRINGS.newGame.start }))
      await waitFor(() => expect(screen.getAllByRole('row')).toHaveLength(Number(n) + 1))
    }
    expect(api.createGame).toHaveBeenCalledTimes(3)
    expect(localStorage.getItem('wordle.currentGameId')).toBe('g3')
  })
})

describe('only the current game is kept', () => {
  /**
   * Starts a new game through the New game pop-up.
   * @param {ReturnType<typeof userEvent.setup>} user - The user from renderApp.
   */
  async function startNewGame(user) {
    await user.click(screen.getByRole('button', { name: STRINGS.header.newGame }))
    await user.click(screen.getByRole('button', { name: STRINGS.newGame.start }))
  }

  it('resuming an unfinished game deletes nothing', async () => {
    localStorage.setItem('wordle.currentGameId', 'saved-1')
    api.getGame.mockResolvedValue(makeGame({ id: 'saved-1' }))
    await renderApp()
    expect(api.deleteGame).not.toHaveBeenCalled()
  })

  it('New game deletes the game being left, after the new one exists', async () => {
    api.createGame.mockResolvedValueOnce(makeGame({ id: 'old' })).mockResolvedValueOnce(makeGame({ id: 'new' }))
    const user = await renderApp()

    await startNewGame(user)

    await waitFor(() => expect(api.deleteGame).toHaveBeenCalledWith('old'))
    expect(api.deleteGame).toHaveBeenCalledTimes(1)
    // Created first, deleted second: a failure can never leave the player with no game.
    expect(api.createGame.mock.invocationCallOrder.at(-1)).toBeLessThan(api.deleteGame.mock.invocationCallOrder.at(0))
  })

  it('if creating the new game fails, the current game is kept, not deleted', async () => {
    api.createGame.mockResolvedValueOnce(makeGame({ id: 'old' })).mockRejectedValueOnce(new ApiError(STRINGS.api.unreachable, 0))
    const user = await renderApp()
    await user.keyboard('cr')

    await startNewGame(user)

    expect(await screen.findByText(STRINGS.api.unreachable)).toBeInTheDocument()
    expect(api.deleteGame).not.toHaveBeenCalled()
    expect(rowText(0)).toBe('cr')
  })

  it('a failed delete is ignored: the new game still works', async () => {
    api.createGame.mockResolvedValueOnce(makeGame({ id: 'old' })).mockResolvedValueOnce(makeGame({ id: 'new' }))
    api.deleteGame.mockRejectedValue(new ApiError('Game not found', 404))
    const user = await renderApp()

    await startNewGame(user)
    await user.keyboard('sl')

    expect(rowText(0)).toBe('sl')
    expect(localStorage.getItem('wordle.currentGameId')).toBe('new')
  })
})

describe('How to play pop-up', () => {
  it('explains the rules, using the current game\'s length as the example', async () => {
    api.createGame.mockResolvedValue(makeGame({ word_length: 7 }))
    const user = await renderApp()

    await user.click(screen.getByRole('button', { name: STRINGS.header.howToPlay }))

    const dialog = screen.getByRole('dialog', { name: STRINGS.header.howToPlay })
    expect(dialog).toHaveTextContent(STRINGS.howToPlay.introEnd(7, 8))
    expect(dialog).toHaveTextContent(STRINGS.howToPlay.rules[0])
    expect(dialog).toHaveTextContent(STRINGS.howToPlay.rules[2])
    // One example tile row for each color.
    expect(within(dialog).getByRole('img', { name: /C correct/ })).toBeInTheDocument()
    expect(within(dialog).getByRole('img', { name: /L present/ })).toBeInTheDocument()
    expect(within(dialog).getByRole('img', { name: /U absent/ })).toBeInTheDocument()
  })

  it('closes with Escape and returns focus to the ? button', async () => {
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: STRINGS.header.howToPlay }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: STRINGS.header.howToPlay })).toHaveFocus()
  })

  it('typing while it is open does not reach the board', async () => {
    const user = await renderApp()
    await user.click(screen.getByRole('button', { name: STRINGS.header.howToPlay }))
    await user.keyboard('abc')
    await user.click(screen.getByRole('button', { name: STRINGS.modal.close }))
    expect(rowText(0)).toBe('')
  })
})
