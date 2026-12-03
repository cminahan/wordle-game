"""Tests for the HTTP API in main.py, run against a temporary database."""

import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.words import WordBank, default_word_bank

# A tiny word list so tests know the answer: there is exactly one answer per length.
ANSWERS = ["crane", "planet", "account", "absolute"]
VALID = ["vivid", "nacre", "slate", "rocket", "bicycle", "abstract"]


@pytest.fixture
def client(tmp_path):
    """
    Gives each test its own app with a fresh, empty database.
    input:
        - tmp_path: a temporary folder supplied by pytest (deleted afterwards)
    returns:
        TestClient - sends requests to the app without starting a real server
    """
    app = create_app(db_path=tmp_path / "test.db", word_bank=WordBank(ANSWERS, VALID))
    return TestClient(app)


def new_game(client, length=5):
    """
    Helper: create a game and check it succeeded.
    input:
        - client: the TestClient
        - length: word length for the new game (default 5)
    returns:
        dict - the new game's JSON
    """
    res = client.post("/games", json={"word_length": length})
    assert res.status_code == 201
    return res.json()


def guess(client, game_id, word):
    """
    Helper: submit a guess.
    input:
        - client: the TestClient
        - game_id: the game to guess in
        - word: the guessed word
    returns:
        the HTTP response, so tests can check its status code and JSON
    """
    return client.post(f"/games/{game_id}/guesses", json={"guess": word})


@pytest.mark.parametrize("length", [5, 6, 7, 8])
def test_create_game(client, length):
    """New games start empty with N+1 guesses, and the answer stays hidden."""
    game = new_game(client, length)
    assert game["word_length"] == length
    assert game["max_guesses"] == length + 1
    assert game["guesses_remaining"] == length + 1
    assert game["status"] == "in_progress"
    assert game["guesses"] == []
    assert game["answer"] is None  # never leaked mid-game


def test_create_game_defaults_to_five(client):
    """POST /games with no body makes a 5-letter game."""
    res = client.post("/games")
    assert res.status_code == 201
    assert res.json()["word_length"] == 5


@pytest.mark.parametrize("length", [4, 9, 0])
def test_create_game_rejects_bad_length(client, length):
    """Word lengths outside 5-8 are rejected with 422."""
    assert client.post("/games", json={"word_length": length}).status_code == 422


def test_guess_feedback_and_state(client):
    """A guess returns per-letter feedback, and GET returns the same saved state."""
    game = new_game(client)
    res = guess(client, game["id"], "NACRE")  # case-insensitive
    assert res.status_code == 201
    body = res.json()
    assert body["guesses_remaining"] == 5
    assert body["guesses"][0]["word"] == "nacre"
    assert [l["status"] for l in body["guesses"][0]["letters"]] == [
        "present", "present", "present", "present", "correct",
    ]
    # GET returns the same persisted state.
    assert client.get(f"/games/{game['id']}").json() == body


def test_win(client):
    """Guessing the answer wins, reveals the answer, and blocks further guesses."""
    game = new_game(client)
    body = guess(client, game["id"], "crane").json()
    assert body["status"] == "won"
    assert body["answer"] == "crane"
    assert body["finished_at"] is not None
    assert guess(client, game["id"], "slate").status_code == 409


def test_lose_after_n_plus_one_guesses(client):
    """The game is lost after N+1 wrong guesses, and then no more guesses are allowed."""
    game = new_game(client, 6)
    for i in range(7):
        body = guess(client, game["id"], "rocket").json()
        assert body["status"] == ("lost" if i == 6 else "in_progress")
    assert body["answer"] == "planet"
    assert body["guesses_remaining"] == 0
    assert guess(client, game["id"], "rocket").status_code == 409


def test_rejects_word_not_in_list(client):
    """Made-up words are rejected and don't use up a turn."""
    game = new_game(client)
    res = guess(client, game["id"], "abcde")
    assert res.status_code == 422
    assert res.json()["detail"] == "Not in word list"
    assert client.get(f"/games/{game['id']}").json()["guesses"] == []  # not consumed


def test_rejects_wrong_length(client):
    """A real word with the wrong number of letters is rejected with a clear message."""
    game = new_game(client)
    res = guess(client, game["id"], "rocket")
    assert res.status_code == 422
    assert res.json()["detail"] == "Guess must be 5 letters"


@pytest.mark.parametrize("bad", ["cr4ne", "cra e", "", "abcdefghi"])
def test_rejects_malformed_guess(client, bad):
    """Guesses with digits, spaces, or the wrong size are rejected with 422."""
    game = new_game(client)
    assert guess(client, game["id"], bad).status_code == 422


def test_unknown_game(client):
    """Unknown game ids return 404 for both reading and guessing."""
    assert client.get("/games/nope").status_code == 404
    assert guess(client, "nope", "crane").status_code == 404


def test_multiple_games_are_independent(client):
    """Several games can exist at once without affecting each other."""
    a, b = new_game(client, 5), new_game(client, 8)
    guess(client, a["id"], "crane")
    assert client.get(f"/games/{a['id']}").json()["status"] == "won"
    assert client.get(f"/games/{b['id']}").json()["status"] == "in_progress"


def test_removed_endpoints_are_gone(client):
    """The old games list and the starter's Hello World endpoint no longer exist."""
    new_game(client)
    assert client.get("/games").status_code == 405  # /games now only accepts POST
    assert client.get("/").status_code == 404


def test_games_persist_across_app_restart(tmp_path):
    """
    Games are saved to disk: a second app using the same database file sees them.
    input:
        - tmp_path: a temporary folder supplied by pytest
    """
    bank = WordBank(ANSWERS, VALID)
    first = TestClient(create_app(tmp_path / "db.sqlite", bank))
    game = new_game(first)
    guess(first, game["id"], "slate")
    second = TestClient(create_app(tmp_path / "db.sqlite", bank))
    assert [g["word"] for g in second.get(f"/games/{game['id']}").json()["guesses"]] == ["slate"]


def test_real_word_bank_loads():
    """The real word files load and contain answers for every length 5-8."""
    bank = default_word_bank()
    for n in range(5, 9):
        word = bank.random_answer(n)
        assert len(word) == n and bank.is_valid_guess(word)
    assert bank.is_valid_guess("crane")
    assert not bank.is_valid_guess("xqzvw")


def test_answers_file_setting(tmp_path, monkeypatch):
    """
    ANSWERS_FILE swaps in a different answers list (used by the end-to-end tests),
    while guesses are still checked against the full dictionary.
    input:
        - tmp_path: a temporary folder supplied by pytest
        - monkeypatch: lets the test set an environment variable just for itself
    """
    answers = tmp_path / "answers.txt"
    answers.write_text("crane\nplanet\naccount\nabsolute\n", encoding="utf-8")
    monkeypatch.setenv("ANSWERS_FILE", str(answers))
    default_word_bank.cache_clear()  # forget the real word bank loaded by other tests
    try:
        bank = default_word_bank()
        assert [bank.random_answer(n) for n in range(5, 9)] == ["crane", "planet", "account", "absolute"]
        assert bank.is_valid_guess("slate")  # full dictionary still applies
    finally:
        default_word_bank.cache_clear()  # later tests get the real lists again


def test_delete_game_removes_it_and_its_guesses(tmp_path):
    """
    DELETE removes the game and every guess row, and leaves other games alone.
    input:
        - tmp_path: a temporary folder supplied by pytest
    """
    db = tmp_path / "db.sqlite"
    client = TestClient(create_app(db, WordBank(ANSWERS, VALID)))
    keep, gone = new_game(client), new_game(client)
    guess(client, gone["id"], "slate")
    guess(client, keep["id"], "vivid")

    res = client.delete(f"/games/{gone['id']}")

    assert res.status_code == 204
    assert res.content == b""
    assert client.get(f"/games/{gone['id']}").status_code == 404
    assert client.get(f"/games/{keep['id']}").json()["guesses"][0]["word"] == "vivid"
    # The deleted game's guesses are gone from the database too, not just hidden.
    with sqlite3.connect(db) as conn:
        assert conn.execute("SELECT COUNT(*) FROM guesses WHERE game_id = ?", (gone["id"],)).fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM games").fetchone()[0] == 1


def test_delete_unknown_game(client):
    """Deleting a game that doesn't exist (or was already deleted) returns 404."""
    assert client.delete("/games/nope").status_code == 404
    game = new_game(client)
    assert client.delete(f"/games/{game['id']}").status_code == 204
    assert client.delete(f"/games/{game['id']}").status_code == 404
