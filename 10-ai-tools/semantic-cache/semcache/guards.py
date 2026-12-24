"""Cheap checks for questions that look alike but need different answers.

"Refund for order 1182" and "refund for order 1183" are nearly identical to an embedding.
If two questions differ in one of these ways, the cached answer is never reused.
"""
from __future__ import annotations

import re

NEGATIONS = {"not", "no", "never", "without", "dont", "cant", "wont", "cannot", "isnt", "doesnt", "didnt", "except"}
OPPOSITES = [("enable", "disable"), ("start", "stop"), ("open", "close"), ("increase", "decrease"), ("before", "after"), ("cheapest", "fastest"),
             ("minimum", "maximum"), ("min", "max"), ("buy", "sell"), ("add", "remove"), ("upgrade", "downgrade"), ("on", "off"), ("to", "from")]
PERSONAL = re.compile(r"\b(my (order|account|balance|bill|invoice|appointment|results?|package|subscription) (status|number|today|now)|where('?s| is) my|today|right now|currently|latest|this (week|month)|tomorrow|yesterday)\b", re.I)


def words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9.$%]+", text.lower().replace("'", "").replace("’", ""))


def numbers(text: str) -> list[str]:
    return sorted(re.findall(r"\d+(?:[.,]\d+)*", text))


def names(text: str) -> set[str]:
    """Capitalised words that don't start a sentence, such as Toronto or iPhone."""
    found = re.findall(r"(?<![.!?]\s)(?<!^)\b([A-Z][a-z]+|[A-Z]{2,}|[a-z]+[A-Z]\w*)\b", text)
    return {w.lower() for w in found if w != "I"}


def conflict(new: str, cached: str) -> str | None:
    """Why these two can't share an answer, or None."""
    if numbers(new) != numbers(cached):
        return "different numbers"
    a, b = set(words(new)), set(words(cached))
    if bool(a & NEGATIONS) != bool(b & NEGATIONS):
        return "one says not"
    for x, y in OPPOSITES[:-1]:
        if (x in a and y in b and y not in a) or (y in a and x in b and x not in a):
            return f"{x} against {y}"
    if names(new) and names(cached) and names(new) != names(cached):
        return "different names"
    return None


def cacheable(text: str) -> bool:
    """Questions about one person's data or about right now should always go to the model."""
    return not PERSONAL.search(text)
