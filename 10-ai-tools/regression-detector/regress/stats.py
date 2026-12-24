"""The statistics, in plain Python.

Both versions answer the same questions, so we compare them question by question. Only the
questions where they disagree carry information. That's McNemar's test, and it finds
smaller real drops than comparing two averages.
"""
from __future__ import annotations

import math
import random


def mcnemar(broke: int, fixed: int) -> float:
    """Chance of at least this many breaks if the versions were equally good (one-sided, exact)."""
    n = broke + fixed
    return min(1.0, sum(math.comb(n, k) for k in range(broke, n + 1)) / 2 ** n) if n else 1.0


def sign_flip(drops: list[float], rounds: int = 5000, seed: int = 0) -> float:
    """The same question when each case was run several times and has a pass rate, not a yes or no."""
    moved = [d for d in drops if d]
    if not moved:
        return 1.0
    rng, total = random.Random(seed), sum(moved)
    extreme = sum(sum(d if rng.random() < 0.5 else -d for d in moved) >= total - 1e-12 for _ in range(rounds))
    return (extreme + 1) / (rounds + 1)


def holm(p_values: dict[str, float]) -> dict[str, float]:
    """Adjusts for looking at many groups at once: check 20 and one looks bad by luck alone."""
    adjusted, highest = {}, 0.0
    for i, (name, p) in enumerate(sorted(p_values.items(), key=lambda x: x[1])):
        highest = max(highest, min(1.0, p * (len(p_values) - i)))
        adjusted[name] = highest
    return adjusted


def change_range(pairs: list[tuple[float, float]], rounds: int = 2000, seed: int = 0) -> tuple[float, float]:
    """A 95% range for the average change, by resampling cases."""
    rng, n = random.Random(seed), len(pairs)
    changes = [b - a for a, b in pairs]
    means = sorted(sum(rng.choices(changes, k=n)) / n for _ in range(rounds))
    return means[int(rounds * 0.025)], means[int(rounds * 0.975) - 1]


def smallest_visible_drop(n: int, disagree: float) -> float:
    """Roughly the smallest drop this many cases can reveal, 4 times out of 5 (normal approximation)."""
    return min(1.0, (1.645 + 0.842) * math.sqrt(max(disagree, 0.02) / n)) if n else 1.0
