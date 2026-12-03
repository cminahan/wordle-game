import { STRINGS } from '../constants/strings'

// Key layout, top row to bottom. "enter" and "backspace" are the two wide keys.
const ROWS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['enter', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'backspace'],
]

/**
 * Text shown on a key.
 * @param {string} key - A letter, "enter" or "backspace".
 * @returns {string} The label: the letter itself, "Enter", or a backspace symbol.
 */
function label(key) {
  if (key === 'enter') return STRINGS.keyboard.enter
  if (key === 'backspace') return STRINGS.keyboard.backspaceIcon
  return key
}

/**
 * Name a screen reader announces for a key (and that tests find it by).
 * @param {string} key - A letter, "enter" or "backspace".
 * @param {string} [status] - The letter's color status, if known.
 * @returns {string} "Enter", "Backspace", or the letter plus its status, e.g. "r present".
 */
function ariaLabel(key, status) {
  if (key === 'enter') return STRINGS.keyboard.enter
  if (key === 'backspace') return STRINGS.keyboard.backspaceLabel
  return status ? `${key} ${STRINGS.status[status]}` : key
}

/**
 * On-screen keyboard. Each key is colored with the best status that letter has had.
 * @param {object} props
 * @param {Object<string, string>} props.statuses - Map from letter to "correct",
 *   "present" or "absent" (see keyboardStatuses in gameUtils.js).
 * @param {(key: string) => void} props.onKey - Called with the key pressed: a letter,
 *   "enter" or "backspace".
 * @param {boolean} props.disabled - True to disable every key (e.g. when the game is over).
 */
export default function Keyboard({ statuses, onKey, disabled }) {
  return (
    <div className="keyboard" aria-label={STRINGS.keyboard.label}>
      {ROWS.map((row, i) => (
        <div className="kb-row" key={i}>
          {row.map((key) => (
            <button
              key={key}
              type="button"
              className={['key', key.length > 1 && 'wide', statuses[key]].filter(Boolean).join(' ')}
              // Keep focus off the key so Enter on the physical keyboard doesn't re-press it.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onKey(key)}
              disabled={disabled}
              aria-label={ariaLabel(key, statuses[key])}
            >
              {label(key)}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
