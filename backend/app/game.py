"""Pure Wordle game rules: no I/O, no storage."""

from collections import Counter
from enum import Enum

MIN_WORD_LENGTH = 5
MAX_WORD_LENGTH = 8


class LetterStatus(str, Enum):
    """Status of letters in a guess"""

    CORRECT = "correct"  # green: right letter in the right spot
    PRESENT = "present"  # yellow: in the word, but in a different spot
    ABSENT = "absent"  # grey: not in the word (or all its copies are already matched)


class GameStatus(str, Enum):
    """Status of the game"""

    IN_PROGRESS = "in_progress"  # the player can still guess
    WON = "won"  # the player guessed the answer
    LOST = "lost"  # every guess was used without finding the answer


def max_guesses(word_length: int) -> int:
    """
    Calculates the maximum number of guesses for a game, always N+1 for a N-length word
    input:
        - word_length: an integer representing the length of the answer word
    returns:
        int - the number of guesses allowed, e.g. 6 for a 5-letter word
    """
    return word_length + 1


def score_guess(guess: str, answer: str) -> list[LetterStatus]:
    """
    Scores a guess against the answer with a list of LetterStatus

    Repeated letters work like Wordle: exact matches are marked first, then each
    leftover answer letter can turn at most one guess letter yellow, left to right.
    So guessing "SPEED" against "ABIDE" gives one yellow E and one grey E.
    input:
        - guess: a string representing the guess word (lowercase)
        - answer: a string representing the answer word (lowercase, same length)
    returns:
        list[LetterStatus] - one status per letter, in the same order as the guess
    raises:
        ValueError - if guess and answer are different lengths
    """
    if len(guess) != len(answer):
        raise ValueError("guess and answer must be the same length")

    result = [LetterStatus.ABSENT] * len(guess)
    unmatched = Counter()

    for i, (g, a) in enumerate(zip(guess, answer)):
        if g == a:
            result[i] = LetterStatus.CORRECT
        else:
            unmatched[a] += 1

    for i, g in enumerate(guess):
        if result[i] is not LetterStatus.CORRECT and unmatched[g] > 0:
            result[i] = LetterStatus.PRESENT
            unmatched[g] -= 1

    return result


def next_status(guess: str, answer: str, guesses_used: int, word_length: int) -> GameStatus:
    """
    Determines the game status after a recorded guess
    input:
        - guess: string representing the guess word
        - answer: string representing the answer word
        - guesses_used: integer representing the number of guesses used, including the just recorded one
        - word_length: integer representing the length of the answer word
    returns:
        GameStatus - WON if the guess is the answer, LOST if that was the last
        allowed guess, otherwise IN_PROGRESS
    """
    if guess == answer:
        return GameStatus.WON
    if guesses_used >= max_guesses(word_length):
        return GameStatus.LOST
    return GameStatus.IN_PROGRESS
