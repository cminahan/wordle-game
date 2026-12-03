"""Wordle REST API: the FastAPI app, its endpoints, and the JSON shapes it sends and receives."""

import os
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, field_validator

from .game import (
    MAX_WORD_LENGTH,
    MIN_WORD_LENGTH,
    GameStatus,
    LetterStatus,
    max_guesses,
    score_guess,
)
from .storage import (
    Game,
    GameAlreadyFinished,
    GameNotFound,
    GameStore,
    NotInWordList,
    WrongGuessLength,
)
from .words import WordBank, default_word_bank

# Used when running outside Docker (backend/wordle.db, outside the app code);
# docker-compose sets DATABASE_PATH instead.
DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "wordle.db"


# ---------- Request / response models ----------
# These classes describe the JSON the API accepts and returns. FastAPI uses them to
# check incoming requests (rejecting bad ones with 422) and to build the /docs page.


class CreateGameRequest(BaseModel):
    """
    Request body for POST /games.
    fields:
        - word_length: integer from 5 to 8, defaults to 5
    """

    word_length: int = Field(
        default=5,
        ge=MIN_WORD_LENGTH,
        le=MAX_WORD_LENGTH,
        description="Number of letters in the target word (5-8).",
    )


class GuessRequest(BaseModel):
    """
    Request body for POST /games/{id}/guesses.
    fields:
        - guess: string of 5-8 letters A-Z; spaces around it and capital letters are allowed
    """

    guess: str = Field(
        min_length=MIN_WORD_LENGTH,
        max_length=MAX_WORD_LENGTH,
        pattern=r"^[a-z]+$",
        description="The guessed word. Case-insensitive; letters A-Z only.",
        examples=["crane"],
    )

    @field_validator("guess", mode="before")
    @classmethod
    def normalize(cls, value):
        """
        Cleans up the guess before it is checked: trims spaces and makes it lowercase.
        input:
            - value: the raw "guess" value from the request (normally a string)
        returns:
            the cleaned string, or the value unchanged if it isn't a string
            (so the normal "must be a string" error is reported)
        """
        return value.strip().lower() if isinstance(value, str) else value


class LetterFeedback(BaseModel):
    """
    Feedback for one letter of a guess.
    fields:
        - letter: string, a single lowercase letter
        - status: "correct" (green), "present" (yellow) or "absent" (gray)
    """

    letter: str
    status: LetterStatus


class GuessFeedback(BaseModel):
    """
    One guess and the feedback for each of its letters.
    fields:
        - word: string, the guessed word
        - letters: list of LetterFeedback, one per letter in order
    """

    word: str
    letters: list[LetterFeedback]


class GameResponse(BaseModel):
    """
    The full state of a game, returned by every /games endpoint.
    fields:
        - id: string, the game's unique id
        - word_length: integer, number of letters in the answer
        - max_guesses: integer, total guesses allowed (word_length + 1)
        - guesses_remaining: integer, guesses still available
        - status: "in_progress", "won" or "lost"
        - guesses: list of GuessFeedback, oldest first
        - answer: string once the game is over, null while in progress
        - created_at: string, when the game started (ISO 8601, UTC)
        - finished_at: string when the game ended, or null
    """

    id: str
    word_length: int
    max_guesses: int
    guesses_remaining: int
    status: GameStatus
    guesses: list[GuessFeedback]
    answer: str | None = Field(
        description="Only revealed once the game is over; null while in progress."
    )
    created_at: str
    finished_at: str | None


def to_response(game: Game) -> GameResponse:
    """
    Converts a stored game into the JSON shape the API returns, scoring every guess
    and hiding the answer while the game is still in progress.
    input:
        - game: Game - the game loaded from the database
    returns:
        GameResponse - the game state to send to the client
    """
    total = max_guesses(game.word_length)
    return GameResponse(
        id=game.id,
        word_length=game.word_length,
        max_guesses=total,
        guesses_remaining=total - len(game.guesses),
        status=game.status,
        guesses=[
            GuessFeedback(
                word=word,
                letters=[
                    LetterFeedback(letter=letter, status=s)
                    for letter, s in zip(word, score_guess(word, game.answer))
                ],
            )
            for word in game.guesses
        ],
        answer=game.answer if game.status is not GameStatus.IN_PROGRESS else None,
        created_at=game.created_at,
        finished_at=game.finished_at,
    )


# ---------- App ----------


def create_app(db_path: str | Path | None = None, word_bank: WordBank | None = None) -> FastAPI:
    """
    Builds the FastAPI app with all its endpoints. Tests call this with their own
    database and word list; the real server uses the module-level `app` below.
    input:
        - db_path: optional path to the SQLite database file. If left out, uses the
          DATABASE_PATH environment variable, or backend/wordle.db if that isn't set
        - word_bank: optional WordBank to use. If left out, loads the real word lists
    returns:
        FastAPI - the ready-to-run app
    """
    app = FastAPI(
        title="Wordle API",
        description=(
            "Create Wordle games with 5-8 letter words (N+1 guesses), submit guesses, "
            "and get per-letter feedback: correct (green), present (yellow), absent (gray)."
        ),
    )
    app.add_middleware(
        CORSMiddleware,
        # Any local port, so a Vite server that moved to 5174 etc. still works when
        # calling the API directly (the default frontend setup proxies and needs no CORS).
        allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.state.store = GameStore(db_path or os.environ.get("DATABASE_PATH", DEFAULT_DB_PATH))
    app.state.word_bank = word_bank or default_word_bank()

    def get_store(request: Request) -> GameStore:
        """
        Gives an endpoint the app's GameStore (used with Depends).
        input:
            - request: the incoming request, supplied by FastAPI
        returns:
            GameStore - the database the app was created with
        """
        return request.app.state.store

    def get_word_bank(request: Request) -> WordBank:
        """
        Gives an endpoint the app's WordBank (used with Depends).
        input:
            - request: the incoming request, supplied by FastAPI
        returns:
            WordBank - the word lists the app was created with
        """
        return request.app.state.word_bank

    @app.get("/health")
    def health_check():
        """Health check for monitoring; returns {"status": "healthy"} while the server is up."""
        return {"status": "healthy"}

    @app.post("/games", response_model=GameResponse, status_code=status.HTTP_201_CREATED)
    def create_game(
        body: CreateGameRequest | None = None,
        store: GameStore = Depends(get_store),
        words: WordBank = Depends(get_word_bank),
    ):
        """
        Start a new game with a random answer.
        input:
            - body: optional JSON {"word_length": 5-8}; defaults to 5 letters if left out
            - store, words: supplied automatically by FastAPI
        returns:
            201 with the new game's state
        """
        length = (body or CreateGameRequest()).word_length
        game = store.create_game(length, words.random_answer(length))
        return to_response(game)

    @app.get(
        "/games/{game_id}",
        response_model=GameResponse,
        responses={404: {"description": "Game not found"}},
    )
    def get_game(game_id: str, store: GameStore = Depends(get_store)):
        """
        Get a game's current state and guess history.
        input:
            - game_id: the game's id, from the URL
            - store: supplied automatically by FastAPI
        returns:
            the game's state, or 404 if there is no game with that id
        """
        try:
            return to_response(store.get_game(game_id))
        except GameNotFound:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Game not found")

    @app.delete(
        "/games/{game_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        responses={404: {"description": "Game not found"}},
    )
    def delete_game(game_id: str, store: GameStore = Depends(get_store)):
        """
        Permanently delete a game and its guesses. The frontend calls this for the
        game a browser is leaving, so only each browser's current game is kept.
        input:
            - game_id: the game's id, from the URL
            - store: supplied automatically by FastAPI
        returns:
            204 with no body, or 404 if there is no game with that id
        """
        try:
            store.delete_game(game_id)
        except GameNotFound:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Game not found")
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    @app.post(
        "/games/{game_id}/guesses",
        response_model=GameResponse,
        status_code=status.HTTP_201_CREATED,
        responses={
            404: {"description": "Game not found"},
            409: {"description": "Game is already over"},
            422: {"description": "Wrong length, not a real word, or malformed guess"},
        },
    )
    def submit_guess(
        game_id: str,
        body: GuessRequest,
        store: GameStore = Depends(get_store),
        words: WordBank = Depends(get_word_bank),
    ):
        """
        Submit a guess.
        input:
            - game_id: the game's id, from the URL
            - body: JSON {"guess": "crane"}
            - store, words: supplied automatically by FastAPI
        returns:
            201 with the updated game (the new guess is last in `guesses`), or
            404 unknown game, 409 game already over, 422 wrong length / not a word
        """
        try:
            game = store.add_guess(game_id, body.guess, words.is_valid_guess)
        except GameNotFound:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Game not found")
        except GameAlreadyFinished:
            raise HTTPException(status.HTTP_409_CONFLICT, "Game is already over")
        except WrongGuessLength as e:
            raise HTTPException(422, str(e))
        except NotInWordList:
            raise HTTPException(422, "Not in word list")
        return to_response(game)

    return app


# The app uvicorn runs ("uvicorn main:app").
app = create_app()
