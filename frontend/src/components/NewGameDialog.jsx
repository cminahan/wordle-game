import { useState } from 'react'
import { STRINGS } from '../constants/strings'
import { WORD_LENGTHS } from '../utils/gameUtils'
import Modal from './Modal'

/**
 * Pop-up for starting a new game: pick a word length (5-8), then Start game.
 * Closes without starting via Cancel, the × button, the Escape key, or a click
 * outside the window (see Modal).
 * @param {object} props
 * @param {number} props.initialLength - Length selected when the pop-up opens
 *   (the current game's length).
 * @param {boolean} props.busy - True while a request is in progress; disables Start game.
 * @param {(length: number) => void} props.onConfirm - Called with the chosen length
 *   when the player clicks Start game (or presses Enter on a length).
 * @param {() => void} props.onCancel - Called when the player closes the pop-up.
 */
export default function NewGameDialog({ initialLength, busy, onConfirm, onCancel }) {
  const [length, setLength] = useState(initialLength)

  /**
   * Extra keys for this pop-up: 5-8 pick a length, Enter on a length starts the game.
   * @param {React.KeyboardEvent} e - The key event.
   */
  function onKeyDown(e) {
    if (e.key === 'Enter' && e.target.getAttribute('role') === 'radio') {
      e.preventDefault()
      if (!busy) onConfirm(length)
    } else if (/^[5-8]$/.test(e.key)) {
      setLength(Number(e.key))
    }
  }

  return (
    <Modal title={STRINGS.newGame.title} onClose={onCancel} onKeyDown={onKeyDown}>
      <p className="modal-label" id="length-label">
        {STRINGS.newGame.question}
      </p>
      <div className="length-picker" role="radiogroup" aria-labelledby="length-label">
        {WORD_LENGTHS.map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === length}
            className={n === length ? 'active' : ''}
            onClick={() => setLength(n)}
            data-autofocus={n === initialLength ? '' : undefined}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="modal-hint">
        {STRINGS.newGame.hint(length, length + 1)}
      </p>

      <div className="modal-actions">
        <button type="button" className="secondary" onClick={onCancel}>
          {STRINGS.newGame.cancel}
        </button>
        <button type="button" className="primary" onClick={() => onConfirm(length)} disabled={busy}>
          {STRINGS.newGame.start}
        </button>
      </div>
    </Modal>
  )
}
