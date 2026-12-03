"""Word lists: curated answers to pick from, and a large dictionary for validating guesses."""

import os
import random
from functools import lru_cache
from pathlib import Path
from typing import Iterable

from .game import MAX_WORD_LENGTH, MIN_WORD_LENGTH

DATA_DIR = Path(__file__).parent / "data"


class WordBank:
    """
    Holds the possible answer words and the dictionary of words players may guess.
    Built once when the app starts; tests build small ones with their own words.
    input:
        - answers: list of strings that can be picked as a game's answer
          (common, non-plural words); needs at least one for each length 5-8
        - valid_guesses: list of strings representing every accepted guess;
          the answers are added to it automatically
    raises:
        ValueError - if some word length from 5 to 8 has no answer words
    """

    def __init__(self, answers: Iterable[str], valid_guesses: Iterable[str]):
        answers = {w.strip().lower() for w in answers if w.strip()}
        self._answers_by_length = {
            n: sorted(w for w in answers if len(w) == n)
            for n in range(MIN_WORD_LENGTH, MAX_WORD_LENGTH + 1)
        }
        # Every possible answer must also be an accepted guess.
        self._valid = {w.strip().lower() for w in valid_guesses if w.strip()} | answers

        empty = [n for n, words in self._answers_by_length.items() if not words]
        if empty:
            raise ValueError(f"No answer words for lengths: {empty}")

    def random_answer(self, length: int) -> str:
        """
        Chooses a random word from the answers.txt file
        input:
            - length: integer representing the length of the word the player chose
        returns:
            string - a lowercase answer word with `length` letters
        """
        return random.choice(self._answers_by_length[length])

    def is_valid_guess(self, word: str) -> bool:
        """
        Checks whether a guess is in valid_words.txt (or is one of the answers)
        input:
            - word: string representing the guess (any case)
        returns:
            bool - True if the word is accepted as a guess
        """
        return word.lower() in self._valid


def _read_words(path: str | Path) -> list[str]:
    """
    Reads a file and returns a list of all the words
    input:
        - path: the file to read (one word per line); a bare filename is looked up
          inside backend/app/data
    returns:
        list of strings - the words in the file
    """
    with open(DATA_DIR / path, encoding="utf-8") as f:
        return f.read().split()


@lru_cache(maxsize=1)
def default_word_bank() -> WordBank:
    """
    Builds the WordBank from answers.txt and valid_words.txt.
    The files are only read on the first call; later calls reuse the same WordBank.

    The ANSWERS_FILE environment variable can point to a different answers list.
    The end-to-end tests use this to give the test server one known answer per
    length, so they know what to type to win. Normal play never sets it.
    returns:
        WordBank - the word lists used by the app
    """
    answers = os.environ.get("ANSWERS_FILE") or "answers.txt"
    return WordBank(_read_words(answers), _read_words("valid_words.txt"))
