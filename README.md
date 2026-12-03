# Wordle Full Stack Assessment

## Background

Wordle is a simple game in which you have to guess a five-letter word. You get six guesses, learning a little more information with each guess, and eventually narrow your guesses down to find the answer.

You can play an online version of Wordle [here](https://www.nytimes.com/games/wordle/index.html).

## Rules

1. Letters that are in the answer and in the right place turn green.
2. Letters that are in the answer but in the wrong place turn yellow.
3. Letters that are not in the answer turn gray.
4. Answers are never plural.
5. Letters can appear more than once. So if your guess includes two of one letter, they may both turn yellow, both turn green, or one could be yellow and the other green.
6. Each guess must be a valid word in Wordle's dictionary. You can't guess ABCDE, for instance.
7. You do not have to include correct letters in subsequent guesses.
8. You have six guesses to solve the Wordle.

## Goal

Your goal is to design and build a full stack Wordle application with both a REST API backend and a React frontend.

In our version of Wordle, there are 2 key differences from the original:

1. **Multiple Games**: The user can create and play as many games as they want.
2. **Configurable Word Length**: The user can configure the number of letters in the target word to be anywhere between 5 to 8 letters, but they will always only have N+1 turns to guess the word. For instance, traditional Wordle involves guessing a five-letter word over six turns, but in our version, the user can pick 7 as the number of letters and get 8 turns to guess the word.

### Backend Requirements

- Build a REST API that supports:
  - Creating a new game (with configurable word length 5-8)
  - Submitting guesses and receiving feedback (green/yellow/gray for each letter)
  - Retrieving game state
  - Validating that guesses are real words
- Use appropriate data storage for game state

### Frontend Requirements

- Build a React UI that allows users to:
  - Start a new game with a selected word length (5-8 letters)
  - Enter guesses via an on-screen keyboard or physical keyboard
  - See feedback for each guess (green/yellow/gray letters)
  - View their guess history for the current game
  - See when they've won or lost

**Use of AI is allowed and encouraged for this assessment.**

---

## Getting Started

This repository includes boilerplate code to help you get started quickly.

### Project Structure

```
wordle-starter/
├── frontend/           # React application (Vite)
│   ├── src/            # app code: App.jsx, api/, utils/, styles/, components/
│   ├── tests/          # frontend tests (Vitest)
│   └── e2e/            # end-to-end tests (Playwright)
├── backend/            # FastAPI application
│   ├── app/            # app code: main.py, game.py, words.py, storage.py, data/
│   ├── tests/          # backend tests (pytest)
│   ├── requirements.txt
│   └── Dockerfile
├── docker-compose.yml       # the backend you play against
├── docker-compose.e2e.yml   # a separate test backend for the end-to-end tests
└── README.md
```

### Frontend

The frontend is a React application built with Vite. Its dev server proxies `/api` requests to the backend, so the two work together without CORS setup.

```bash
cd frontend
npm install
npm run dev
```

The frontend will be available at `http://localhost:5173`.

**Frontend layout** (`frontend/src/`):
- `main.jsx` - Entry point; mounts `App` into the page
- `App.jsx` - Main application component: game state, keyboard handling, pop-ups
- `api/api.js` - All requests to the backend
- `constants/strings.js` - All text shown to the player, including screen-reader labels; components never hard-code text
- `utils/gameUtils.js` - Small helpers with no UI (keyboard colors, word lengths)
- `styles/index.css` - Global colors, fonts, light/dark theme
- `styles/App.css` - Layout, board, keyboard and pop-up styles
- `components/` - UI pieces: `Board`, `Keyboard`, `Modal`, `NewGameDialog`, `HowToPlay`, `Toast`

Tests live in `frontend/tests/`, laid out the same way.

### Backend

The backend is a FastAPI application with CORS already configured for the frontend. Run it using Docker Compose:

```bash
docker compose up --build
```

This will build and start the backend container with hot-reloading enabled. The API will be available at `http://localhost:8000`.

To run in detached mode (background):

```bash
docker compose up -d --build
```

To stop the container:

```bash
docker compose down
```

API documentation is automatically available at `http://localhost:8000/docs`.

**Backend layout** (`backend/`):
- `app/main.py` - API endpoints and the JSON shapes they send and receive
- `app/game.py` - Pure game rules: scoring guesses, N+1 turns, won/lost
- `app/words.py` + `app/data/` - Answer list and guess dictionary
- `app/storage.py` - SQLite database: saving, loading and deleting games
- `tests/` - Backend tests (pytest)
- `requirements.txt` - Python dependencies; `Dockerfile` - how the container is built

The server runs `uvicorn app.main:app`. Inside the container the backend folder is mounted at `/code`.

### API Reference

| Method | Path | Body | Description |
|---|---|---|---|
| `POST` | `/games` | `{"word_length": 5}` (optional, 5-8, default 5) | Create a game. Returns `201` + game state. |
| `GET` | `/games/{id}` | | Get a game's state and guess history. |
| `POST` | `/games/{id}/guesses` | `{"guess": "crane"}` | Submit a guess. Returns `201` + updated game state. |
| `DELETE` | `/games/{id}` | | Delete a game and its guesses. Returns `204`. The frontend calls this for the game a browser leaves, so only each browser's current game is stored. |
| `GET` | `/health` | | Returns `{"status": "healthy"}` while the server is up. |

There is deliberately no endpoint that lists games: each browser only knows its own game's id, so no one can see, play or delete anyone else's game.

Game state:

```json
{
  "id": "2a634c27-...",
  "word_length": 5,
  "max_guesses": 6,
  "guesses_remaining": 5,
  "status": "in_progress",
  "guesses": [
    { "word": "crane", "letters": [
      { "letter": "c", "status": "absent" },
      { "letter": "r", "status": "present" },
      { "letter": "a", "status": "correct" },
      { "letter": "n", "status": "absent" },
      { "letter": "e", "status": "absent" }
    ]}
  ],
  "answer": null,
  "created_at": "2026-11-24T18:00:00+00:00",
  "finished_at": null
}
```

- `status` is `in_progress`, `won`, or `lost`. Letter `status` is `correct` (green), `present` (yellow), or `absent` (gray).
- `answer` is `null` until the game is over.
- Errors: `404` unknown game, `409` game already over, `422` wrong length / not in word list / malformed. The `detail` field holds a message such as `"Not in word list"` or `"Guess must be 6 letters"`.

**Storage:** games are stored in SQLite in the `wordle-data` Docker volume, so they survive restarts. The frontend deletes the game a browser leaves, so only each browser's current game is kept.

### Testing

102 automated tests in three layers: 38 backend, 56 frontend, and 8 end-to-end.

```bash
# Backend (pytest, runs inside the container)
docker compose run --rm backend pytest

# Frontend (Vitest + React Testing Library, no backend or Docker needed)
cd frontend
npm test            # run once
npm run test:watch  # re-run on every save

# End-to-end (Playwright: a real browser plays the real app; Docker Desktop must be running)
cd frontend
npx playwright install chromium   # once, downloads the test browser
npm run test:e2e
```

- **Backend** (`backend/tests/`): scoring edge cases such as repeated letters, win and loss, every error code, multiple games, persistence across restarts, and deleting games. API tests use a temporary database and a small known word list.
- **Frontend** (`frontend/tests/`, laid out like `src/`): typing with both keyboards, submitting guesses, error messages, win and loss banners, and the How to play and New game pop-ups. `App.test.jsx` replaces `api.js` with a fake backend so each test controls the server's answers. `constants/strings.test.jsx` checks that every string in `strings.js` appears on screen exactly as written, and fails if a string has no test. Two helper files sit alongside the tests: `setup.js` runs before every test, and `fixtures.js` builds game data in one line.
- **End-to-end** (`frontend/e2e/`): winning, losing, rejected words, every word length, How to play, resuming after a reload, a fresh game after a finished one, and deleting the old game. A full run takes about 15 seconds. It never touches your real games:
    - `npm run test:e2e` starts a separate test backend in Docker (`docker-compose.e2e.yml`, port 8001, throwaway database) and its own Vite server on port 5175, and removes them when done.
    - The test backend reads `frontend/e2e/answers.txt` (via the `ANSWERS_FILE` setting), one known answer per length, so the tests know what to type to win.
    - If a test fails, `npx playwright show-trace` on the file in `frontend/test-results/` replays it step by step.

On Windows, if PowerShell blocks `npm` scripts, use `npm.cmd test` or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

### Development Workflow

1. Start the backend with `docker compose up --build`
2. Start the frontend with `cd frontend && npm install && npm run dev`
3. Build your API endpoints in `backend/app/main.py`
4. Build your UI in the `frontend/src/` directory
5. The frontend calls `/api/...` on its own address; the Vite dev server forwards those requests to the backend at `http://localhost:8000` (see `frontend/vite.config.js`)
6. Run the tests (see [Testing](#testing)) before committing

