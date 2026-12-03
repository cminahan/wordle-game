import { expect, test } from '@playwright/test'

// The test backend uses e2e/answers.txt: exactly one answer per word length.
const ANSWER = { 5: 'crane', 6: 'planet', 7: 'account', 8: 'absolute' }
const BACKEND = 'http://localhost:8001'

// Each test gets a brand-new browser (empty localStorage), so every test starts
// with its own fresh 5-letter game.

/**
 * All board rows, top to bottom.
 * @param {import('@playwright/test').Page} page
 */
const rows = (page) => page.getByRole('row')

/**
 * Types a word on the physical keyboard, presses Enter, and waits until that row
 * has been scored (its tiles have colors) before continuing.
 * @param {import('@playwright/test').Page} page
 * @param {string} word - The guess.
 * @param {number} rowIndex - Which board row the guess lands in (0 = top).
 */
async function guess(page, word, rowIndex) {
  await page.keyboard.type(word)
  await page.keyboard.press('Enter')
  await expect(rows(page).nth(rowIndex).getByRole('gridcell').first()).toHaveClass(/correct|present|absent/)
}

/**
 * Starts a new game of the given length through the New game pop-up.
 * @param {import('@playwright/test').Page} page
 * @param {number} length - 5 to 8.
 */
async function startNewGame(page, length) {
  await page.getByRole('button', { name: 'New game' }).click()
  const dialog = page.getByRole('dialog', { name: 'New game' })
  await dialog.getByRole('radio', { name: String(length) }).click()
  await dialog.getByRole('button', { name: 'Start game' }).click()
  await expect(dialog).toBeHidden()
  await expect(rows(page)).toHaveCount(length + 1)
}

/**
 * The id of the game this browser is playing (what the app saved in localStorage).
 * @param {import('@playwright/test').Page} page
 */
const currentGameId = (page) => page.evaluate(() => localStorage.getItem('wordle.currentGameId'))

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(rows(page)).toHaveCount(6) // the first visit starts a 5-letter game
})

test('winning: guess the answer and see the win banner', async ({ page }) => {
  await guess(page, ANSWER[5], 0)

  for (const tile of await rows(page).first().getByRole('gridcell').all()) {
    await expect(tile).toHaveClass(/correct/)
  }
  await expect(page.getByRole('status')).toContainText('Solved! You got it in 1 of 6.')
  await expect(page.getByRole('button', { name: 'q' })).toBeDisabled()
})

test('losing: six wrong guesses reveal the answer', async ({ page }) => {
  for (let i = 0; i < 6; i++) await guess(page, 'slate', i)

  await expect(page.getByRole('status')).toContainText(`Out of guesses. The word was ${ANSWER[5]}.`)
})

test('a made-up word is rejected and does not use a turn', async ({ page }) => {
  await page.keyboard.type('xqzvw')
  await page.keyboard.press('Enter')

  await expect(page.getByText('Not in word list')).toBeVisible()
  await expect(rows(page).first()).toHaveText('xqzvw') // still there to fix
  await expect(rows(page).first().getByRole('gridcell').first()).not.toHaveClass(/correct|present|absent/)

  // Fix it and the same row is used for the real guess.
  for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace')
  await guess(page, 'slate', 0)
  await expect(rows(page)).toHaveCount(6)
})

test('New game gives the right board for every word length, and each can be won', async ({ page }) => {
  for (const length of [5, 6, 7, 8]) {
    await startNewGame(page, length)
    for (const row of await rows(page).all()) {
      await expect(row.getByRole('gridcell')).toHaveCount(length)
    }
  }
  // The last game started is 8 letters: win it with its known answer.
  await guess(page, ANSWER[8], 0)
  await expect(page.getByRole('status')).toContainText('Solved! You got it in 1 of 9.')
})

test('How to play opens with the rules and closes with Escape', async ({ page }) => {
  await page.getByRole('button', { name: 'How to play' }).click()
  const dialog = page.getByRole('dialog', { name: 'How to play' })
  await expect(dialog).toContainText('this 5-letter game gives you 6')

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('reloading mid-game resumes the same game', async ({ page }) => {
  const id = await currentGameId(page)
  await guess(page, 'slate', 0)

  await page.reload()

  await expect(rows(page).first()).toHaveText('slate')
  await expect(rows(page).first().getByRole('gridcell').first()).toHaveClass(/correct|present|absent/)
  expect(await currentGameId(page)).toBe(id)
})

test('reloading after a finished game starts a fresh one of the same length', async ({ page }) => {
  await startNewGame(page, 6)
  await guess(page, ANSWER[6], 0)
  await expect(page.getByRole('status')).toContainText('Solved!')
  const finishedId = await currentGameId(page)

  await page.reload()

  await expect(rows(page)).toHaveCount(7) // still 6 letters
  await expect(rows(page).first()).toHaveText('') // fresh board
  await expect(page.getByRole('status')).toHaveCount(0) // no win banner
  expect(await currentGameId(page)).not.toBe(finishedId)
})

test('starting a new game deletes the old one from the backend', async ({ page, request }) => {
  const oldId = await currentGameId(page)
  await guess(page, 'slate', 0)

  await startNewGame(page, 7)
  const newId = await currentGameId(page)

  // The delete happens just after the new game opens, so allow it a moment.
  await expect.poll(async () => (await request.get(`${BACKEND}/games/${oldId}`)).status()).toBe(404)
  expect((await request.get(`${BACKEND}/games/${newId}`)).status()).toBe(200)
})
