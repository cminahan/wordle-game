/** Word lengths the player can choose from. */
export const WORD_LENGTHS = [5, 6, 7, 8]

// Higher rank wins: a letter seen as green stays green even if it was yellow earlier.
const RANK = { absent: 1, present: 2, correct: 3 }

/**
 * Works out the best-known status of each letter across all guesses, for coloring
 * the on-screen keyboard.
 * @param {object[]} guesses - The game's guesses, each with a `letters` array of
 *   `{ letter, status }`.
 * @returns {Object<string, string>} Map from letter to "correct", "present" or
 *   "absent". Letters not guessed yet are missing.
 */
export function keyboardStatuses(guesses) {
  const result = {}
  for (const guess of guesses) {
    for (const { letter, status } of guess.letters) {
      if (!result[letter] || RANK[status] > RANK[result[letter]]) result[letter] = status
    }
  }
  return result
}
