"""Quick checks on an answer. They decide whether a cheaper model's work is good enough to use.

The savings are only as trustworthy as these checks, so give each task the strictest one
that fits: valid JSON with the right keys, one of a fixed set of labels, code that passes
its tests, or a judge model.
"""
from __future__ import annotations

import json
import re
from typing import Callable

Check = Callable[[str], bool]


def not_empty(text: str) -> bool:
    return bool(text.strip())


def no_refusal(text: str) -> bool:
    return not re.match(r"\s*(i'?m sorry|i can(no|')t|i am unable|i'?m unable|as an ai)", text.lower().replace("’", "'"))


def json_with(*keys: str) -> Check:
    def check(text: str) -> bool:
        body = re.sub(r"^\s*```(?:json)?|```\s*$", "", text.strip())
        try:
            value = json.loads(body)
        except ValueError:
            return False
        return isinstance(value, dict) and all(value.get(k) not in (None, "") for k in keys)
    return check


def one_of(*labels: str) -> Check:
    allowed = {label.lower() for label in labels}
    return lambda text: text.strip().strip(".\"'").lower() in allowed


def length(low: int = 1, high: int = 10_000) -> Check:
    """In words."""
    return lambda text: low <= len(text.split()) <= high


def from_config(rules: dict) -> list[Check]:
    """Builds checks from the settings file, such as {"json_with": ["name", "total"]}."""
    built: list[Check] = [not_empty, no_refusal]
    makers = {"json_with": json_with, "one_of": one_of, "length": length}
    for name, args in rules.items():
        if name not in makers:
            raise ValueError(f"Unknown check {name!r}. Choose from {', '.join(makers)}.")
        built.append(makers[name](*args))
    return built
