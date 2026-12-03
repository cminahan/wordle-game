"""SQLite persistence for games and guesses.

SQLite is built into Python, needs no extra service, and keeps games across restarts.
Guess feedback is not stored: it is recomputed from (guess, answer) on read.
"""

import sqlite3
import uuid
from collections.abc import Callable
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from .game import GameStatus, next_status

SCHEMA = """
CREATE TABLE IF NOT EXISTS games (
    id          TEXT PRIMARY KEY,
    word_length INTEGER NOT NULL CHECK (word_length BETWEEN 5 AND 8),
    answer      TEXT NOT NULL,
    status      TEXT NOT NULL,
    created_at  TEXT NOT NULL,
    finished_at TEXT
);

CREATE TABLE IF NOT EXISTS guesses (
    game_id    TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    turn       INTEGER NOT NULL,
    word       TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (game_id, turn)
);

CREATE INDEX IF NOT EXISTS idx_games_created_at ON games(created_at);
"""


class GameNotFound(Exception):
    """Raised when no game exists with the requested id."""


class GameAlreadyFinished(Exception):
    """Raised when a guess is submitted to a game that is already won or lost."""


class WrongGuessLength(Exception):
    """Raised when a guess has a different number of letters than the game's answer.

    input:
        - expected: int - the game's word length, used in the error message
    """

    def __init__(self, expected: int):
        super().__init__(f"Guess must be {expected} letters")


class NotInWordList(Exception):
    """Raised when a guess is not a real word in the dictionary."""


@dataclass
class Game:
    """One game as stored in the database.

    fields:
        - id: str - unique id (a UUID)
        - word_length: int - number of letters in the answer (5-8)
        - answer: str - the secret word
        - status: GameStatus - in progress, won or lost
        - created_at: str - when the game started (ISO 8601, UTC)
        - finished_at: str | None - when it was won or lost, or None if still going
        - guesses: list[str] - guessed words, oldest first
    """

    id: str
    word_length: int
    answer: str
    status: GameStatus
    created_at: str
    finished_at: str | None = None
    guesses: list[str] = field(default_factory=list)


def _now() -> str:
    """Get the current time as text to store in the database.

    returns:
        str - current UTC time in ISO 8601 format, e.g. "2026-11-24T17:36:07.664453+00:00"
    """
    return datetime.now(timezone.utc).isoformat()


class GameStore:
    """Saves and loads games in a SQLite database file.

    input:
        - db_path: str | Path - path to the database file; it and its folder are
          created if missing.
    """

    def __init__(self, db_path: str | Path):
        self.db_path = str(db_path)
        Path(self.db_path).parent.mkdir(parents=True, exist_ok=True)
        with self._connect() as conn:
            conn.executescript(SCHEMA)

    @contextmanager
    def _connect(self):
        """Open a database connection for a `with` block and close it afterwards.

        Rows come back as sqlite3.Row, so columns can be read by name.
        yields:
            sqlite3.Connection - an open connection in autocommit mode
        """
        # Autocommit mode; write transactions are opened explicitly with BEGIN IMMEDIATE.
        conn = sqlite3.connect(self.db_path, timeout=5, isolation_level=None)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
        finally:
            conn.close()

    @contextmanager
    def _write_transaction(self):
        """Run a `with` block as one all-or-nothing database transaction.

        Takes the write lock up front so concurrent guesses on one game are handled
        one at a time. If the block raises an error, every change in it is undone.
        yields:
            sqlite3.Connection - a connection inside an open transaction
        """
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            try:
                yield conn
            except BaseException:
                conn.execute("ROLLBACK")
                raise
            conn.execute("COMMIT")

    @staticmethod
    def _load(conn: sqlite3.Connection, game_id: str) -> Game | None:
        """Read one game and its guesses from the database.

        input:
            - conn: sqlite3.Connection - an open connection to read with
            - game_id: str - the id of the game
        returns:
            Game | None - the game with its guesses in order, or None if not found
        """
        row = conn.execute("SELECT * FROM games WHERE id = ?", (game_id,)).fetchone()
        if row is None:
            return None
        guesses = [
            r["word"]
            for r in conn.execute(
                "SELECT word FROM guesses WHERE game_id = ? ORDER BY turn", (game_id,)
            )
        ]
        return Game(
            id=row["id"],
            word_length=row["word_length"],
            answer=row["answer"],
            status=GameStatus(row["status"]),
            created_at=row["created_at"],
            finished_at=row["finished_at"],
            guesses=guesses,
        )

    def create_game(self, word_length: int, answer: str) -> Game:
        """Create and save a new game.

        input:
            - word_length: int - the length of the answer word (5-8)
            - answer: str - the answer for the new game
        returns:
            Game - the new game, in progress with no guesses
        """
        game = Game(
            id=str(uuid.uuid4()),
            word_length=word_length,
            answer=answer,
            status=GameStatus.IN_PROGRESS,
            created_at=_now(),
        )
        with self._write_transaction() as conn:
            conn.execute(
                "INSERT INTO games (id, word_length, answer, status, created_at) VALUES (?, ?, ?, ?, ?)",
                (game.id, game.word_length, game.answer, game.status.value, game.created_at),
            )
        return game

    def get_game(self, game_id: str) -> Game:
        """Load one game by id.

        input:
            - game_id: str - the id of the game
        returns:
            Game - the game with all its guesses
        raises:
            GameNotFound - if no game has that id
        """
        with self._connect() as conn:
            game = self._load(conn, game_id)
        if game is None:
            raise GameNotFound(game_id)
        return game

    def delete_game(self, game_id: str) -> None:
        """Permanently delete a game and all of its guesses.

        The frontend calls this for the game a browser is leaving, so the database
        only keeps each browser's current game.
        input:
            - game_id: str - the id of the game
        raises:
            GameNotFound - if no game has that id
        """
        with self._write_transaction() as conn:
            # Guesses are removed automatically (ON DELETE CASCADE in SCHEMA).
            deleted = conn.execute("DELETE FROM games WHERE id = ?", (game_id,)).rowcount
        if deleted == 0:
            raise GameNotFound(game_id)

    def add_guess(self, game_id: str, word: str, is_valid_word: Callable[[str], bool]) -> Game:
        """Validate and record a guess, then automatically update the game's status.

        All checks and the save happen in one transaction, so two guesses sent at
        the same moment can't both take the same turn.
        input:
            - game_id: str - the id of the game
            - word: str - the guess, lowercase
            - is_valid_word: function - returns a boolean indicating whether word is a valid word
        returns:
            Game - the updated game, with the new guess last in `guesses`
        raises:
            GameNotFound - if no game has that id
            GameAlreadyFinished - if the game is already won or lost
            WrongGuessLength - if the guess has the wrong number of letters
            NotInWordList - if is_valid_word returns False
        """
        with self._write_transaction() as conn:
            game = self._load(conn, game_id)
            if game is None:
                raise GameNotFound(game_id)
            if game.status is not GameStatus.IN_PROGRESS:
                raise GameAlreadyFinished(game_id)
            if len(word) != game.word_length:
                raise WrongGuessLength(game.word_length)
            if not is_valid_word(word):
                raise NotInWordList(word)

            now = _now()
            turn = len(game.guesses) + 1
            conn.execute(
                "INSERT INTO guesses (game_id, turn, word, created_at) VALUES (?, ?, ?, ?)",
                (game_id, turn, word, now),
            )
            status = next_status(word, game.answer, turn, game.word_length)
            if status is not GameStatus.IN_PROGRESS:
                conn.execute(
                    "UPDATE games SET status = ?, finished_at = ? WHERE id = ?",
                    (status.value, now, game_id),
                )
                game.finished_at = now
            game.status = status
            game.guesses.append(word)
        return game
