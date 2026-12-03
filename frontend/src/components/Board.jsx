import { STRINGS } from '../constants/strings'

/**
 * One square on the board.
 * @param {object} props
 * @param {string} [props.letter=''] - The letter shown, or empty.
 * @param {string} [props.status] - "correct", "present" or "absent" once the guess is
 *   scored; leave out for letters still being typed.
 * @param {number} props.index - Position in the row, used to stagger the flip animation.
 * @param {boolean} [props.reveal] - True to play the flip animation (newest guess only).
 * @param {boolean} [props.typed] - True for tiles in unscored rows, so a typed letter
 *   gets the darker border and "pop" animation.
 */
function Tile({ letter = '', status, index, reveal, typed }) {
  const classes = ['tile', status, typed && letter && 'filled', reveal && 'reveal']
  return (
    <div
      className={classes.filter(Boolean).join(' ')}
      style={{ '--i': index }}
      aria-label={
        letter
          ? `${letter.toUpperCase()}${status ? ` ${STRINGS.status[status]}` : ''}`
          : STRINGS.board.emptyTile
      }
      role="gridcell"
    >
      {letter}
    </div>
  )
}

/**
 * The game board: a grid of max_guesses rows by word_length columns. Shows submitted
 * guesses with their colors, then the row being typed, then empty rows.
 * @param {object} props
 * @param {object} props.game - The game state from the API.
 * @param {string} props.input - Letters typed so far for the current guess.
 * @param {number|null} props.revealRow - Index of the row to animate (the guess just
 *   submitted), or null for no animation.
 * @param {number} props.shakeCount - Goes up each time a guess is rejected; changing it
 *   makes the current row shake.
 */
export default function Board({ game, input, revealRow, shakeCount }) {
  const cols = game.word_length
  const rows = []

  for (let r = 0; r < game.max_guesses; r++) {
    const guess = game.guesses[r]
    const isInputRow = !guess && r === game.guesses.length && game.status === 'in_progress'

    let tiles
    if (guess) {
      tiles = guess.letters.map((l, i) => (
        <Tile key={i} index={i} letter={l.letter} status={l.status} reveal={r === revealRow} />
      ))
    } else {
      tiles = Array.from({ length: cols }, (_, i) => (
        <Tile key={i} index={i} letter={isInputRow ? input[i] : ''} typed />
      ))
    }

    rows.push(
      <div
        // Changing the key on a rejected guess remounts the row, replaying the shake.
        key={isInputRow ? `input-${shakeCount}` : r}
        className={`row${isInputRow && shakeCount > 0 ? ' shake' : ''}`}
        role="row"
      >
        {tiles}
      </div>,
    )
  }

  return (
    <div
      className="board"
      role="grid"
      aria-label={STRINGS.board.label}
      style={{ '--cols': cols, '--rows': game.max_guesses }}
    >
      {rows}
    </div>
  )
}
