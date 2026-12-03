import { useEffect, useId, useRef } from 'react'
import { STRINGS } from '../constants/strings'

/**
 * A pop-up window over a dimmed page, shared by the New game and How to play pop-ups.
 * Handles everything they have in common: the title bar with a × button, closing on
 * Escape or a click outside, keeping keyboard focus inside while open, and keeping
 * key presses away from the game's own keyboard listener.
 * @param {object} props
 * @param {string} props.title - Heading shown at the top; also the name screen readers announce.
 * @param {() => void} props.onClose - Called when the player closes the pop-up.
 * @param {(e: React.KeyboardEvent) => void} [props.onKeyDown] - Extra key handling for
 *   this pop-up (called for keys other than Escape and Tab).
 * @param {string} [props.className] - Extra CSS class for the window, e.g. to size it.
 * @param {React.ReactNode} props.children - The pop-up's content.
 *
 * Focus starts on the first element marked `data-autofocus`, or the first button.
 */
export default function Modal({ title, onClose, onKeyDown, className = '', children }) {
  const ref = useRef(null)
  const titleId = useId()

  // When the pop-up opens, move keyboard focus into it.
  useEffect(() => {
    const el = ref.current
    const target = el.querySelector('[data-autofocus]') ?? el.querySelector('button:not(:disabled)')
    target?.focus()
  }, [])

  /**
   * Escape closes the pop-up; Tab cycles through its buttons without leaving it;
   * any other key goes to the pop-up's own onKeyDown.
   * @param {React.KeyboardEvent} e - The key event.
   */
  function handleKeyDown(e) {
    // Keep these keys away from the game's own keyboard listener.
    e.stopPropagation()

    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'Tab') {
      const buttons = [...ref.current.querySelectorAll('button:not(:disabled)')]
      const first = buttons.at(0)
      const last = buttons.at(-1)
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    } else {
      onKeyDown?.(e)
    }
  }

  return (
    <div
      className="modal-backdrop"
      // A click on the dimmed area outside the window closes it.
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={`modal ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={ref}
        onKeyDown={handleKeyDown}
      >
        <div className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" aria-label={STRINGS.modal.close} onClick={onClose}>
            {STRINGS.modal.closeIcon}
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}
