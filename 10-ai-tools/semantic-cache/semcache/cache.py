from __future__ import annotations

import hashlib
import json
import random
import sqlite3
import threading
import time
from array import array
from dataclasses import dataclass
from typing import Callable, Optional

from .decide import recheck_chance, shared_start
from .embed import LexicalEmbedder, dot
from .guards import cacheable, conflict


@dataclass
class Hit:
    answer: str
    question: str          # the cached question that matched
    similarity: float
    kind: str              # "exact" or "similar"


@dataclass
class Miss:
    reason: str
    neighbour: Optional[int] = None      # the closest cached entry, if we should learn from this one
    similarity: float = 0.0


class SemanticCache:
    """
    cache = SemanticCache("cache.db", max_error=0.02)
    answer, result = cache.ask("How do I reset my password?", call_my_llm, scope="support-v3")

    scope   keeps answers apart. Put anything in it that changes the answer: the model, the
            system prompt version, the customer. Different scopes never share.
    same    decides whether two answers mean the same thing. The default compares text; for
            long answers pass a function that asks a small model.
    """

    def __init__(self, path: str = ":memory:", embed: Callable[[str], list[float]] | None = None, max_error: float = 0.02,
                 ttl: float = 7 * 86400, floor: float = 0.35, same: Callable[[str, str], bool] | None = None,
                 rng: random.Random | None = None, clock: Callable[[], float] = time.time):
        self.embed = embed or LexicalEmbedder()
        self.max_error, self.ttl, self.floor = max_error, ttl, floor
        self.same = same or (lambda a, b: " ".join(a.lower().split()) == " ".join(b.lower().split()))
        self.rng, self.clock = rng or random.Random(), clock
        self.lock = threading.RLock()
        self.starts: dict[str, tuple[int, dict | None]] = {}   # scope -> (checks counted, head start)
        self.pools: dict[str, list] = {}
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS entries (id INTEGER PRIMARY KEY, scope TEXT, hash TEXT, question TEXT, answer TEXT, vector BLOB, seen TEXT DEFAULT '[]', made REAL, hits INTEGER DEFAULT 0);
            CREATE INDEX IF NOT EXISTS by_hash ON entries (scope, hash);
            CREATE TABLE IF NOT EXISTS counts (name TEXT PRIMARY KEY, n INTEGER);
        """)
        self.vectors: dict[str, dict[int, list[float]]] = {}
        for id_, scope, blob, seen in self.db.execute("SELECT id, scope, vector, seen FROM entries").fetchall():
            self.pools.setdefault(scope, []).extend(tuple(x) for x in json.loads(seen))
            self.vectors.setdefault(scope, {})[id_] = list(array("d", blob))

    # ---------- Reading ----------
    @staticmethod
    def _hash(question: str) -> str:
        return hashlib.sha256(" ".join(question.lower().split()).encode()).hexdigest()

    def lookup(self, question: str, scope: str = "") -> Hit | Miss:
        with self.lock:
            result = self._lookup(question, scope)
            self._count(result.kind if isinstance(result, Hit) else "miss")
            self.db.commit()
            return result

    def _lookup(self, question: str, scope: str) -> Hit | Miss:
        if not cacheable(question):
            return Miss("depends on the person or the moment")
        fresh = self.clock() - self.ttl
        row = self.db.execute("SELECT id, answer, question FROM entries WHERE scope = ? AND hash = ? AND made > ?", (scope, self._hash(question), fresh)).fetchone()
        if row:
            self.db.execute("UPDATE entries SET hits = hits + 1 WHERE id = ?", (row[0],))
            return Hit(row[1], row[2], 1.0, "exact")
        id_, similarity = self._nearest(question, scope)
        if id_ is None or similarity < self.floor:
            return Miss("nothing similar")
        cached, answer, seen, made = self.db.execute("SELECT question, answer, seen, made FROM entries WHERE id = ?", (id_,)).fetchone()
        if made <= fresh:
            self._drop(id_, scope)
            return Miss("the cached answer expired")
        why = conflict(question, cached)
        if why:
            return Miss(f"looks similar, but {why}")
        chance = recheck_chance(similarity, [tuple(x) for x in json.loads(seen)], self.max_error, self._start(scope))
        if self.rng.random() < chance:
            return Miss("still learning about this question", id_, similarity)
        self.db.execute("UPDATE entries SET hits = hits + 1 WHERE id = ?", (id_,))
        return Hit(answer, cached, similarity, "similar")

    def _start(self, scope: str) -> dict | None:
        pool = self.pools.setdefault(scope, [])
        counted, start = self.starts.get(scope, (-25, None))
        if len(pool) - counted >= 25:  # refresh now and then, not on every request
            start = shared_start(pool[-400:])
            self.starts[scope] = (len(pool), start)
        return start

    def _nearest(self, question: str, scope: str) -> tuple[Optional[int], float]:
        vector = self.embed(question)
        best, score = None, -1.0
        for id_, other in self.vectors.get(scope, {}).items():  # fine to tens of thousands of entries; use a vector index beyond that
            s = dot(vector, other)
            if s > score:
                best, score = id_, s
        return best, score

    # ---------- Writing ----------
    def learn(self, question: str, answer: str, miss: Miss, scope: str = "") -> None:
        """Call after a miss with the model's fresh answer."""
        with self.lock:
            if not cacheable(question):
                return
            if miss.neighbour is not None:
                row = self.db.execute("SELECT answer, seen FROM entries WHERE id = ?", (miss.neighbour,)).fetchone()
                if row:
                    right = self.same(row[0], answer)
                    self.pools.setdefault(scope, []).append((miss.similarity, right))
                    seen = (json.loads(row[1]) + [[round(miss.similarity, 4), right]])[-60:]  # recent checks matter most
                    self.db.execute("UPDATE entries SET seen = ? WHERE id = ?", (json.dumps(seen), miss.neighbour))
                    if right:
                        self.db.commit()
                        return  # the cache already covers this one
            for (old,) in self.db.execute("SELECT id FROM entries WHERE scope = ? AND hash = ?", (scope, self._hash(question))).fetchall():
                self._drop(old, scope)
            vector = self.embed(question)
            cursor = self.db.execute("INSERT INTO entries (scope, hash, question, answer, vector, made) VALUES (?, ?, ?, ?, ?, ?)",
                                     (scope, self._hash(question), question, answer, array("d", vector).tobytes(), self.clock()))
            self.vectors.setdefault(scope, {})[cursor.lastrowid] = vector
            self.db.commit()

    def ask(self, question: str, call: Callable[[str], str], scope: str = "") -> tuple[str, Hit | Miss]:
        """The easy way in: returns a cached answer, or calls the model and learns from it."""
        result = self.lookup(question, scope)
        if isinstance(result, Hit):
            return result.answer, result
        answer = call(question)
        self.learn(question, answer, result, scope)
        return answer, result

    def forget(self, scope: str) -> int:
        """Drop a whole scope, for example after changing a prompt."""
        with self.lock:
            n = self.db.execute("DELETE FROM entries WHERE scope = ?", (scope,)).rowcount
            self.vectors.pop(scope, None)
            self.db.commit()
            return n

    def _drop(self, id_: int, scope: str) -> None:
        self.db.execute("DELETE FROM entries WHERE id = ?", (id_,))
        self.vectors.get(scope, {}).pop(id_, None)

    def _count(self, name: str) -> None:
        self.db.execute("INSERT INTO counts VALUES (?, 1) ON CONFLICT (name) DO UPDATE SET n = n + 1", (name,))

    def stats(self) -> dict:
        counts = {"exact": 0, "similar": 0, "miss": 0, **dict(self.db.execute("SELECT name, n FROM counts"))}
        total = sum(counts.values())
        return {**counts, "entries": self.db.execute("SELECT count(*) FROM entries").fetchone()[0], "hit_rate": (total - counts["miss"]) / total if total else 0.0}
