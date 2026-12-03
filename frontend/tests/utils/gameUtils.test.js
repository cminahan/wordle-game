import { describe, expect, it } from 'vitest'
import { keyboardStatuses } from '../../src/utils/gameUtils'
import { makeGame } from '../fixtures'

describe('keyboardStatuses', () => {
  it('returns nothing before any guesses', () => {
    expect(keyboardStatuses([])).toEqual({})
  })

  it('colors each guessed letter', () => {
    const { guesses } = makeGame({ guesses: [['crane', 'apaac']] })
    expect(keyboardStatuses(guesses)).toEqual({
      c: 'absent',
      r: 'present',
      a: 'absent',
      n: 'absent',
      e: 'correct',
    })
  })

  it('keeps the best status a letter has had, in any order', () => {
    // "s" is yellow, then green, then yellow again: the key stays green.
    const { guesses } = makeGame({
      guesses: [
        ['spore', 'paaaa'],
        ['sunny', 'caaaa'],
        ['bossy', 'aapaa'],
      ],
    })
    expect(keyboardStatuses(guesses).s).toBe('correct')
  })

  it('a green or yellow letter is not downgraded by a gray copy of it', () => {
    // Second "e" in "speed" is gray only because the answer has one E.
    const { guesses } = makeGame({ guesses: [['speed', 'aapap']] })
    expect(keyboardStatuses(guesses).e).toBe('present')
  })
})
