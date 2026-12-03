import { useEffect } from 'react'

/**
 * Short-lived message shown over the board, e.g. "Not in word list". It disappears
 * on its own after 1.8 seconds. Screen readers announce it as it appears.
 * @param {object} props
 * @param {{text: string, id: number}|null} props.message - The message to show, or
 *   null for none. A new `id` restarts the timer even if the text is the same.
 * @param {() => void} props.onDone - Called when the message should be cleared.
 */
export default function Toast({ message, onDone }) {
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(onDone, 1800)
    return () => clearTimeout(timer)
  }, [message, onDone])

  return (
    <div className="toast-region" aria-live="assertive">
      {message && (
        <div className="toast" key={message.id}>
          {message.text}
        </div>
      )}
    </div>
  )
}
