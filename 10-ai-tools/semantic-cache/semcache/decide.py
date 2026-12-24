"""When is a cached answer safe to reuse?

One similarity cut-off for every question is the usual approach, and its weak spot: "reset
my password" and "cancel my order" don't have equally close neighbours. This follows the
idea in vCache (Schroeder et al., "Verified Semantic Prompt Caching", ICLR 2026): each
cached entry learns its own curve from checked examples, and we reuse its answer only as
often as a chosen error limit allows.

This is a small independent version on a fixed grid, not the authors' code.
"""
from __future__ import annotations

import math

BOUNDARIES = [i / 50 for i in range(10, 56)]      # similarity where reuse becomes a coin flip (over 1 = never)
STEEPNESS = [8.0, 16.0, 32.0, 64.0]
DOUBTS = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2]


def curve(similarity: float, boundary: float, steepness: float) -> float:
    return 1 / (1 + math.exp(-steepness * (similarity - boundary)))


def _fit(seen) -> tuple[dict, dict]:
    """How well each boundary explains what we've seen: {boundary: log weight}, {boundary: steepness}."""
    logs, steep = {}, {}
    for boundary in BOUNDARIES:
        options = []
        for steepness in STEEPNESS:
            log = 0.0
            for s, right in seen:
                p = min(max(curve(s, boundary, steepness), 1e-9), 1 - 1e-9)
                log += math.log(p if right else 1 - p)
            options.append((log, steepness))
        top, steep[boundary] = max(options)
        logs[boundary] = top + math.log(sum(math.exp(o - top) for o, _ in options))
    return logs, steep


def shared_start(pooled: list[tuple[float, bool]], worth: float = 4.0) -> dict | None:
    """A head start for new entries, from checks on all the others.

    However many checks went in, it counts as only a few, so an entry's own history soon wins.
    """
    if len(pooled) < 20:
        return None
    logs, _ = _fit(pooled)
    return {b: log * worth / len(pooled) for b, log in logs.items()}


def recheck_chance(similarity: float, seen: list[tuple[float, bool]], max_error: float, start: dict | None = None) -> float:
    """The share of the time to ask the model anyway. 1 = always ask, 0 = safe to reuse.

    seen holds (similarity, was the cached answer right?) for one cached entry.
    """
    if not seen and not start:
        return 1.0
    logs, steep = _fit(seen)
    if start:
        logs = {b: log + start[b] for b, log in logs.items()}
    top = max(logs.values())
    weights = {b: math.exp(log - top) for b, log in logs.items()}
    total = sum(weights.values()) or 1.0

    lowest = 1.0
    for doubt in DOUBTS:
        # The most cautious boundary we can't rule out at this level of doubt.
        running, cautious = 0.0, BOUNDARIES[-1]
        for boundary in BOUNDARIES:
            running += weights[boundary] / total
            if running >= 1 - doubt:
                cautious = boundary
                break
        sure = (1 - doubt) * curve(similarity, cautious, steep[cautious])
        if sure < 1:
            lowest = min(lowest, max(0.0, ((1 - max_error) - sure) / (1 - sure)))
    return lowest
