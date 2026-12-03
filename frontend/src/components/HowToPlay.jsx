import { Fragment } from 'react'
import { STRINGS } from '../constants/strings'
import Modal from './Modal'

const T = STRINGS.howToPlay

/**
 * A row of small example tiles for the rules, with one tile colored.
 * @param {object} props
 * @param {string} props.word - The example word (lowercase).
 * @param {number} props.index - Which letter gets the color.
 * @param {'correct'|'present'|'absent'} props.status - The color to show.
 */
function Example({ word, index, status }) {
  const label = T.exampleLabel(word.toUpperCase(), word[index].toUpperCase(), STRINGS.status[status])
  return (
    <div className="example-row" role="img" aria-label={label}>
      {[...word].map((letter, i) => (
        <div key={i} className={`tile ${i === index ? status : 'filled'}`} aria-hidden="true">
          {letter}
        </div>
      ))}
    </div>
  )
}

/**
 * "How to play" pop-up explaining the rules, the colors and the controls.
 * @param {object} props
 * @param {number} props.wordLength - Letters in the current game, used to give a
 *   concrete example of the number of guesses.
 * @param {() => void} props.onClose - Called when the player closes the pop-up.
 */
export default function HowToPlay({ wordLength, onClose }) {
  return (
    <Modal title={T.title} onClose={onClose} className="modal-wide">
      <div className="rules">
        <p>
          {T.introStart}
          <strong>{T.introLetters}</strong>
          {T.introMiddle}
          <strong>{T.introGuesses}</strong>
          {T.introEnd(wordLength, wordLength + 1)}
        </p>
        <ul>
          {T.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>

        <h3>{T.colorsHeading}</h3>
        {T.examples.map(({ word, index, status, name, text }) => (
          <Fragment key={word}>
            <Example word={word} index={index} status={status} />
            <p>
              <strong>{name}</strong> {text}
            </p>
          </Fragment>
        ))}

        <h3>{T.controlsHeading}</h3>
        <ul>
          <li>{T.controlsTyping}</li>
          <li>
            <strong>{T.controlsNewGameName}</strong>
            {T.controlsNewGameText}
          </li>
        </ul>
      </div>
    </Modal>
  )
}
