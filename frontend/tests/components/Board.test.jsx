import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Board from '../../src/components/Board'
import { makeGame } from '../fixtures'

/**
 * Renders the board and returns its rows.
 * @param {object} game - Game state (see makeGame).
 * @param {string} [input=''] - Letters typed so far.
 * @returns {HTMLElement[]} One element per board row, top to bottom.
 */
function renderRows(game, input = '') {
  render(<Board game={game} input={input} revealRow={null} shakeCount={0} />)
  return screen.getAllByRole('row')
}

describe('Board', () => {
  it.each([5, 6, 7, 8])('a %i-letter game has N+1 rows of N tiles', (n) => {
    const rows = renderRows(makeGame({ word_length: n }))
    expect(rows).toHaveLength(n + 1)
    for (const row of rows) expect(within(row).getAllByRole('gridcell')).toHaveLength(n)
  })

  it('shows each past guess with its letter colors', () => {
    const rows = renderRows(makeGame({ guesses: [['crane', 'apaac']] }))
    const tiles = within(rows[0]).getAllByRole('gridcell')
    expect(tiles.map((t) => t.textContent).join('')).toBe('crane')
    expect(tiles[0]).toHaveClass('absent')
    expect(tiles[1]).toHaveClass('present')
    expect(tiles[4]).toHaveClass('correct')
  })

  it('shows typed letters in the row after the last guess', () => {
    const rows = renderRows(makeGame({ guesses: [['crane', 'aaaaa']] }), 'sl')
    const tiles = within(rows[1]).getAllByRole('gridcell')
    expect(tiles[0]).toHaveTextContent('s')
    expect(tiles[1]).toHaveTextContent('l')
    expect(tiles[2]).toHaveTextContent('')
    // Typed tiles have no color until the guess is scored.
    expect(tiles[0]).not.toHaveClass('correct', 'present', 'absent')
  })

  it('does not show typed letters once the game is over', () => {
    const game = makeGame({ guesses: [['crane', 'ccccc']], status: 'won', answer: 'crane' })
    const rows = renderRows(game, 'sl')
    expect(rows[1]).toHaveTextContent('')
  })
})
