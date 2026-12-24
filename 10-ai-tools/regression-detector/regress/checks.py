"""Scoring one answer. Every check in a case must pass."""
from __future__ import annotations

import json
import re


def grade(output: str, checks: dict) -> list[str]:
    """Returns the names of the checks that failed. An empty list means the answer passed."""
    text, failed = output.strip(), []
    for name, want in checks.items():
        if name == "equals":
            ok = text.lower() == str(want).lower()
        elif name == "contains":
            ok = all(str(w).lower() in text.lower() for w in _many(want))
        elif name == "avoids":
            ok = not any(str(w).lower() in text.lower() for w in _many(want))
        elif name == "matches":
            ok = re.search(want, text) is not None
        elif name == "json_keys":
            try:
                value = json.loads(re.sub(r"^```(?:json)?|```$", "", text).strip())
                ok = isinstance(value, dict) and all(k in value for k in want)
            except ValueError:
                ok = False
        elif name == "max_words":
            ok = len(text.split()) <= want
        else:
            raise ValueError(f"Unknown check {name!r}. Use equals, contains, avoids, matches, json_keys or max_words.")
        if not ok:
            failed.append(name)
    return failed


def _many(value) -> list:
    return value if isinstance(value, list) else [value]
