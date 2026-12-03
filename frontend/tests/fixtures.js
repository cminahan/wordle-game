/**
 * Builds a game object shaped exactly like the backend's GameResponse, so tests can
 * describe a game in one line instead of writing out the whole JSON.
 * @param {object} [overrides]
 * @param {string} [overrides.id='game-1'] - The game's id.
 * @param {number} [overrides.word_length=5] - Letters in the answer.
 * @param {Array<[string, string]>} [overrides.guesses=[]] - Guesses as
 *   [word, pattern] pairs, where the pattern has one letter per tile:
 *   c = correct, p = present, a = absent. E.g. ['crane', 'cpaac'].
 * @param {string} [overrides.status='in_progress'] - "in_progress", "won" or "lost".
 * @param {string|null} [overrides.answer=null] - Only set for finished games.
 * @returns {object} The game state.
 */
export function makeGame({
  id = 'game-1',
  word_length = 5,
  guesses = [],
  status = 'in_progress',
  answer = null,
} = {}) {
  const STATUS = { c: 'correct', p: 'present', a: 'absent' }
  const max = word_length + 1
  return {
    id,
    word_length,
    max_guesses: max,
    guesses_remaining: max - guesses.length,
    status,
    guesses: guesses.map(([word, pattern]) => ({
      word,
      letters: [...word].map((letter, i) => ({ letter, status: STATUS[pattern[i]] })),
    })),
    answer,
    created_at: '2026-11-25T12:00:00+00:00',
    finished_at: status === 'in_progress' ? null : '2026-11-25T12:05:00+00:00',
  }
}
