import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api/api'
import './styles/App.css'
import Board from './components/Board'
import HowToPlay from './components/HowToPlay'
import Keyboard from './components/Keyboard'
import NewGameDialog from './components/NewGameDialog'
import Toast from './components/Toast'
import { STRINGS } from './constants/strings'
import { keyboardStatuses } from './utils/gameUtils'

const STORAGE_KEY = 'wordle.currentGameId'
const REVEAL_STEP_S = 0.22 // per-tile flip delay; keep in sync with App.css

/**
 * Reads the id of the game this browser was last playing.
 * @returns {string|null} The saved id, or null if none is saved or storage is blocked.
 */
function readSavedGameId() {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

/**
 * Remembers the current game's id in the browser so a page reload resumes it.
 * @param {string} id - The game's id.
 */
function saveGameId(id) {
  try {
    localStorage.setItem(STORAGE_KEY, id)
  } catch {
    // Storage unavailable (private mode etc.): resuming on reload just won't work.
  }
}

/**
 * The whole Wordle app: loads or starts a game, handles typing from both keyboards,
 * sends guesses to the backend, and shows the board, result and the two pop-ups
 * (How to play and New game).
 * Takes no props.
 */
function App() {
  const [game, setGame] = useState(null) // current game state from the API
  const [dialog, setDialog] = useState(null) // open pop-up: 'help', 'new-game' or null
  const [input, setInput] = useState('') // letters typed for the current guess
  const [busy, setBusy] = useState(false) // true while a request is in flight
  const [fatalError, setFatalError] = useState(null) // message if the first load failed
  const [message, setMessage] = useState(null) // toast message: { text, id } or null
  const [shakeCount, setShakeCount] = useState(0) // bumped to shake the current row
  const [revealRow, setRevealRow] = useState(null) // row index to flip-animate, or null
  const initialized = useRef(false)
  const returnFocus = useRef(null) // the button that opened a pop-up; focus returns there

  /**
   * Shows a toast message over the board.
   * @param {string} text - The message to show.
   */
  const showMessage = useCallback((text) => setMessage({ text, id: Date.now() }), [])

  /** Hides the toast message (called by Toast when its timer runs out). */
  const clearMessage = useCallback(() => setMessage(null), [])

  /**
   * Shows a message and shakes the current row, for a guess that wasn't accepted.
   * @param {string} text - Why the guess was rejected.
   */
  const rejectInput = useCallback(
    (text) => {
      showMessage(text)
      setShakeCount((c) => c + 1)
    },
    [showMessage],
  )

  /**
   * Makes a game the current one: shows it, clears typed letters and animations,
   * and remembers it for the next page load.
   * @param {object} g - Game state from the API.
   */
  const openGame = useCallback((g) => {
    setGame(g)
    setInput('')
    setRevealRow(null)
    setShakeCount(0)
    saveGameId(g.id)
  }, [])

  /**
   * Switches to a newly created game and deletes the game this browser is leaving,
   * so the database only keeps each browser's current game. The new game is opened
   * first, so a failed delete never costs the player anything (it is just skipped).
   * @param {object} newGame - The game just created by the API.
   * @param {string|null|undefined} previousId - Id of the game being left, if any.
   */
  const replaceGame = useCallback(
    (newGame, previousId) => {
      openGame(newGame)
      if (previousId && previousId !== newGame.id) {
        api.deleteGame(previousId).catch(() => {})
      }
    },
    [openGame],
  )

  /**
   * First load: resumes the last game from this browser if it is still in progress.
   * If that game is already won or lost, starts a fresh one with the same number of
   * letters and deletes the finished one. If there is no saved game (or it no longer
   * exists), starts a 5-letter one. Shows the error screen if the backend can't be reached.
   */
  const init = useCallback(async () => {
    try {
      let saved = null
      const savedId = readSavedGameId()
      if (savedId) {
        try {
          saved = await api.getGame(savedId)
        } catch (e) {
          if (e.status !== 404) throw e
        }
      }
      if (saved?.status === 'in_progress') {
        openGame(saved)
      } else {
        replaceGame(await api.createGame(saved?.word_length ?? 5), saved?.id)
      }
    } catch (e) {
      setFatalError(e.message)
    }
  }, [openGame, replaceGame])

  useEffect(() => {
    // Guard against StrictMode's double effect run creating two games.
    if (initialized.current) return
    initialized.current = true
    init()
  }, [init])

  /**
   * Opens a pop-up, remembering which button opened it.
   * @param {'help'|'new-game'} name - Which pop-up to show.
   */
  const openDialog = useCallback((name) => {
    returnFocus.current = document.activeElement
    setDialog(name)
  }, [])

  /** Closes the open pop-up and puts keyboard focus back on the button that opened it. */
  const closeDialog = useCallback(() => {
    setDialog(null)
    returnFocus.current?.focus()
  }, [])

  /**
   * Starts a new game and switches to it (the New game pop-up's Start game button),
   * deleting the game being left. The pop-up closes either way; if creating the game
   * fails, the current game stays and a message explains why.
   * @param {number} length - Letters in the answer, 5 to 8.
   */
  const startGame = useCallback(
    async (length) => {
      setBusy(true)
      const previousId = game?.id
      try {
        replaceGame(await api.createGame(length), previousId)
      } catch (e) {
        showMessage(e.message)
      } finally {
        setBusy(false)
        closeDialog()
      }
    },
    [game?.id, replaceGame, showMessage, closeDialog],
  )

  /**
   * Sends the typed letters as a guess. On success, shows the scored row with its
   * flip animation; on failure (too short, not a word, ...) shakes the row instead.
   */
  const submitGuess = useCallback(async () => {
    if (input.length < game.word_length) {
      rejectInput(STRINGS.app.notEnoughLetters)
      return
    }
    setBusy(true)
    try {
      const updated = await api.submitGuess(game.id, input)
      setGame(updated)
      setInput('')
      setRevealRow(updated.guesses.length - 1)
    } catch (e) {
      rejectInput(e.message)
      // Game changed elsewhere (e.g. finished in another tab): resync.
      if (e.status === 409) api.getGame(game.id).then(setGame).catch(() => {})
    } finally {
      setBusy(false)
    }
  }, [game, input, rejectInput])

  const playing = game?.status === 'in_progress'

  /**
   * Handles one key press from either keyboard. Ignored when the game is over or a
   * request is in progress.
   * @param {string} key - A lowercase letter, "enter" or "backspace".
   */
  const handleKey = useCallback(
    (key) => {
      if (!playing || busy) return
      if (key === 'enter') submitGuess()
      else if (key === 'backspace') setInput((s) => s.slice(0, -1))
      else if (/^[a-z]$/.test(key)) setInput((s) => (s.length < game.word_length ? s + key : s))
    },
    [playing, busy, submitGuess, game?.word_length],
  )

  // Physical keyboard: listen for key presses anywhere on the page.
  useEffect(() => {
    /**
     * Passes letters, Enter and Backspace to handleKey, skipping shortcuts like
     * Ctrl+R and typing inside form fields.
     * @param {KeyboardEvent} e - The browser's key event.
     */
    function onKeyDown(e) {
      if (dialog) return // an open pop-up handles its own keys
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return
      const key = e.key.toLowerCase()
      // While playing, Enter always submits (even if a button has focus).
      // Once the game is over, let Enter activate focused buttons like "Play again".
      if (key === 'enter' && !playing) return
      if (key === 'enter' || key === 'backspace' || /^[a-z]$/.test(key)) {
        e.preventDefault()
        handleKey(key)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleKey, playing, dialog])

  const letterStatuses = useMemo(() => keyboardStatuses(game?.guesses ?? []), [game])

  const header = (
    <header className="header">
      {/* Not shown, but screen readers still announce the page's name. */}
      <h1 className="visually-hidden">{STRINGS.app.title}</h1>
      {game && (
        <div className="header-actions">
          <button
            type="button"
            className="icon-button info-button"
            aria-label={STRINGS.header.howToPlay}
            title={STRINGS.header.howToPlay}
            onClick={() => openDialog('help')}
          >
            {STRINGS.header.howToPlayIcon}
          </button>
          <button type="button" className="primary new-game-button" onClick={() => openDialog('new-game')}>
            {STRINGS.header.newGame}
          </button>
        </div>
      )}
    </header>
  )

  if (!game) {
    return (
      <div className="app">
        {header}
        <main className="play">
          {fatalError ? (
            <div className="fatal" role="alert">
              <p>
                <strong>{fatalError}</strong>
              </p>
              <p className="muted">
                {STRINGS.fatal.hintBefore}
                <code>{STRINGS.fatal.hintCommand}</code>
                {STRINGS.fatal.hintAfter}
              </p>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setFatalError(null)
                  init()
                }}
              >
                {STRINGS.app.retry}
              </button>
            </div>
          ) : (
            <p className="muted">{STRINGS.app.loading}</p>
          )}
        </main>
      </div>
    )
  }

  const used = game.guesses.length
  const revealDelay = revealRow !== null ? `${game.word_length * REVEAL_STEP_S + 0.3}s` : '0s'

  return (
    <div className="app">
      {header}

      <main className="play">
        <div className="board-wrap">
          <Toast message={message} onDone={clearMessage} />
          <Board key={game.id} game={game} input={input} revealRow={revealRow} shakeCount={shakeCount} />
        </div>

        {!playing && (
          <div
            className={`result ${game.status}`}
            role="status"
            key={game.id}
            style={{ '--delay': revealDelay }}
          >
            {game.status === 'won' ? (
              <p>
                <strong>{STRINGS.result.wonTitle}</strong> {STRINGS.result.wonBody(used, game.max_guesses)}
              </p>
            ) : (
              <p>
                <strong>{STRINGS.result.lostTitle}</strong> {STRINGS.result.lostBodyBefore}{' '}
                <span className="answer-text">{game.answer}</span>
                {STRINGS.result.lostBodyAfter}
              </p>
            )}
            <button type="button" className="primary new-game-button" onClick={() => openDialog('new-game')}>
              {STRINGS.result.playAgain}
            </button>
          </div>
        )}

        <Keyboard statuses={letterStatuses} onKey={handleKey} disabled={!playing} />
      </main>

      {dialog === 'new-game' && (
        <NewGameDialog
          initialLength={game.word_length}
          busy={busy}
          onConfirm={startGame}
          onCancel={closeDialog}
        />
      )}
      {dialog === 'help' && <HowToPlay wordLength={game.word_length} onClose={closeDialog} />}
    </div>
  )
}

export default App
