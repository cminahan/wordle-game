/**
 * Every piece of text the player sees or hears (including screen-reader labels), in
 * one place. Components never hard-code text; they read it from here.
 *
 * Grouped by the part of the UI that shows it. Text that needs values filled in is a
 * function taking those values. Where part of a sentence is bold or styled, the
 * sentence is split into pieces and the component puts the markup between them.
 *
 * Not in here: letters typed by the player, the answer word, and messages that come
 * straight from the backend (e.g. "Not in word list").
 */
export const STRINGS = {
  app: {
    title: 'Wordle',
    loading: 'Loading…',
    retry: 'Retry',
    notEnoughLetters: 'Not enough letters',
  },

  header: {
    howToPlay: 'How to play',
    howToPlayIcon: '?',
    newGame: 'New game',
  },

  // Shown in place of the board when the first load fails.
  fatal: {
    hintBefore: 'Make sure the backend is running (',
    hintCommand: 'docker compose up',
    hintAfter: '), then try again.',
  },

  // Banner under the board once the game is over.
  result: {
    wonTitle: 'Solved!',
    /** @param {number} used @param {number} max */
    wonBody: (used, max) => `You got it in ${used} of ${max}.`,
    lostTitle: 'Out of guesses.',
    lostBodyBefore: 'The word was',
    lostBodyAfter: '.',
    playAgain: 'Play again',
  },

  // Screen-reader names for each tile color.
  status: {
    correct: 'correct',
    present: 'present',
    absent: 'absent',
  },

  board: {
    label: 'Guesses',
    emptyTile: 'empty',
  },

  keyboard: {
    label: 'On-screen keyboard',
    enter: 'Enter',
    backspaceLabel: 'Backspace',
    backspaceIcon: '⌫',
  },

  modal: {
    close: 'Close',
    closeIcon: '×',
  },

  newGame: {
    title: 'New game',
    question: 'How many letters?',
    /** @param {number} letters @param {number} guesses */
    hint: (letters, guesses) => `${letters} letters · ${guesses} guesses`,
    cancel: 'Cancel',
    start: 'Start game',
  },

  howToPlay: {
    title: 'How to play',
    introStart: 'Guess the hidden word. A word with ',
    introLetters: 'N letters',
    introMiddle: ' gives you ',
    introGuesses: 'N + 1 guesses',
    /** @param {number} letters @param {number} guesses */
    introEnd: (letters, guesses) => `, so this ${letters}-letter game gives you ${guesses}.`,
    rules: [
      'Each guess must be a real word with the right number of letters.',
      'After each guess, the tiles change color to show how close you were.',
      'Letters can appear more than once. The answer is never a plural.',
    ],
    colorsHeading: 'What the colors mean',
    // One example per color. `index` is the colored letter; the text must match the word.
    examples: [
      { word: 'crane', index: 0, status: 'correct', name: 'Green:', text: 'C is in the word and in the right spot.' },
      { word: 'plant', index: 1, status: 'present', name: 'Yellow:', text: 'L is in the word, but in a different spot.' },
      { word: 'mouse', index: 2, status: 'absent', name: 'Gray:', text: 'U is not in the word.' },
    ],
    /** @param {string} word @param {string} letter @param {string} status - Already a status label. */
    exampleLabel: (word, letter, status) => `${word}, with ${letter} ${status}`,
    controlsHeading: 'Controls',
    controlsTyping: 'Type on your keyboard or tap the on-screen keys. Enter submits, Backspace deletes.',
    controlsNewGameName: 'New game',
    controlsNewGameText: ' starts a fresh game with 5 to 8 letters, as many times as you like.',
  },

  // Errors raised by the API client (see api.js).
  api: {
    unreachable: "Can't reach the game server.",
    lettersOnly: 'Letters A–Z only',
    invalidRequest: 'Invalid request',
    /** @param {number} status */
    requestFailed: (status) => `Request failed (${status})`,
  },
}
