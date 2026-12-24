"""Turning text into vectors.

LexicalEmbedder needs no downloads and no network, but it only sees shared words and
word parts. For real traffic, plug in a trained model: any function str -> list[float]
works, and HTTPEmbedder speaks the common /v1/embeddings format.
"""
from __future__ import annotations

import json
import math
import os
import re
import urllib.request
import zlib

try:
    from math import sumprod as dot          # Python 3.12 and later, much faster
except ImportError:
    def dot(a, b):
        return sum(x * y for x, y in zip(a, b))

STOP = set("a an the is are was be to of in on for and or my me i you your it do does did can could would please how what whats which tell hi hey hello thanks need want there with at this that s".split())
WORD = re.compile(r"[a-z0-9]+")


def _stem(word: str) -> str:
    for end in ("ing", "ies", "ed", "es", "s", "e"):
        if word.endswith(end) and len(word) - len(end) >= 3:
            return word[: -len(end)] + ("y" if end == "ies" else "")
    return word


class LexicalEmbedder:
    """Hashes word stems and three-letter pieces into a unit vector."""

    def __init__(self, size: int = 256):
        self.size = size

    def __call__(self, text: str) -> list[float]:
        words = [w for w in WORD.findall(text.lower()) if w not in STOP] or WORD.findall(text.lower())
        vector = [0.0] * self.size
        for word in words:
            stem = _stem(word)
            self._add(vector, "w:" + stem, 1.0)
            padded = f"^{stem}$"
            for i in range(len(padded) - 2):
                self._add(vector, "g:" + padded[i:i + 3], 0.35)
        length = math.sqrt(sum(v * v for v in vector)) or 1.0
        return [v / length for v in vector]

    def _add(self, vector: list[float], feature: str, weight: float) -> None:
        h = zlib.crc32(feature.encode())
        vector[h % self.size] += weight if h & 0x10000 else -weight


class HTTPEmbedder:
    """Calls any server with an OpenAI-style /v1/embeddings endpoint."""

    def __init__(self, url: str, model: str, key_env: str = "EMBEDDINGS_API_KEY"):
        self.url, self.model, self.key_env = url, model, key_env

    def __call__(self, text: str) -> list[float]:
        request = urllib.request.Request(self.url, json.dumps({"model": self.model, "input": text}).encode(),
                                         {"Content-Type": "application/json", "Authorization": f"Bearer {os.environ.get(self.key_env, '')}"})
        with urllib.request.urlopen(request, timeout=30) as reply:
            vector = json.load(reply)["data"][0]["embedding"]
        length = math.sqrt(sum(v * v for v in vector)) or 1.0
        return [v / length for v in vector]
