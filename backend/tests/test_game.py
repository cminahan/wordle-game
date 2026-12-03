"""Tests for the pure game rules in game.py."""

import pytest

from app.game import GameStatus, LetterStatus, max_guesses, next_status, score_guess

C, P, A = LetterStatus.CORRECT, LetterStatus.PRESENT, LetterStatus.ABSENT


@pytest.mark.parametrize(
    "guess, answer, expected",
    [
        ("crane", "crane", [C, C, C, C, C]),
        ("vivid", "crane", [A, A, A, A, A]),
        ("nacre", "crane", [P, P, P, P, C]),
        # Repeated letter in guess, single in answer: only one gets credit.
        ("speed", "abide", [A, A, P, A, P]),
        # Exact match takes priority: the answer's only E is used by the green,
        # so the earlier Es are gray rather than yellow.
        ("eerie", "crane", [A, A, P, A, C]),
        # Two in guess, two in answer: both credited.
        ("geese", "eerie", [A, C, P, A, C]),
        # Longer words.
        ("absolute", "absolute", [C] * 8),
        ("lavender", "calendar", [P, C, A, C, C, C, A, C]),
    ],
)
def test_score_guess(guess, answer, expected):
    """
    score_guess gives the right colors, including tricky repeated-letter cases.
    input (one row of the table above per run):
        - guess, answer: the words to compare
        - expected: the statuses score_guess should return
    """
    assert score_guess(guess, answer) == expected


def test_score_guess_length_mismatch():
    """score_guess refuses to compare words of different lengths."""
    with pytest.raises(ValueError):
        score_guess("cat", "crane")


@pytest.mark.parametrize("n", [5, 6, 7, 8])
def test_max_guesses_is_n_plus_one(n):
    """
    Every word length gets one more guess than it has letters.
    input:
        - n: the word length being checked
    """
    assert max_guesses(n) == n + 1


def test_next_status():
    """A correct guess wins, the last wrong guess loses, anything else keeps playing."""
    assert next_status("crane", "crane", 6, 5) is GameStatus.WON
    assert next_status("vivid", "crane", 5, 5) is GameStatus.IN_PROGRESS
    assert next_status("vivid", "crane", 6, 5) is GameStatus.LOST
