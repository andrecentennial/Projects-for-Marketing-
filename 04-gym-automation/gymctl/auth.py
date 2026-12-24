"""Trained-operator PINs. Only people the facility has trained may move equipment
(Ontario OHSA: equipment is run by competent, trained workers), so every run asks
for an operator name and PIN once operators are set up.

PINs are never stored: only a salted PBKDF2 hash, in operators.local.json, which
is git-ignored and stays on the gym's computer. Three wrong PINs lock that name
for five minutes."""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
from pathlib import Path

ITERATIONS = 200_000
MAX_TRIES = 3
LOCK_SECONDS = 300


def _hash(pin: str, salt: bytes) -> str:
    return hashlib.pbkdf2_hmac("sha256", pin.encode(), salt, ITERATIONS).hex()


class Operators:
    def __init__(self, path: Path, clock=time.time):
        self.path = Path(path)
        self.clock = clock
        self.data = json.loads(self.path.read_text(encoding="utf-8")) if self.path.exists() else {}

    def __bool__(self):
        return bool(self.data)

    def _save(self):
        self.path.write_text(json.dumps(self.data, indent=2), encoding="utf-8")
        try:
            os.chmod(self.path, 0o600)
        except OSError:
            pass

    def add(self, name: str, pin: str):
        name = name.strip().lower()
        if not name:
            raise ValueError("Name is required")
        if not (pin.isdigit() and 4 <= len(pin) <= 12):
            raise ValueError("PIN must be 4 to 12 digits")
        if len(set(pin)) == 1 or pin in "0123456789012" or pin in "9876543210":
            raise ValueError("PIN is too easy to guess")
        salt = os.urandom(16)
        self.data[name] = {"salt": salt.hex(), "hash": _hash(pin, salt), "fails": 0, "locked_until": 0}
        self._save()

    def remove(self, name: str):
        self.data.pop(name.strip().lower(), None)
        self._save()

    def check(self, name: str, pin: str) -> bool:
        """True if the PIN is right. Raises PermissionError while the name is locked."""
        rec = self.data.get(name.strip().lower())
        if rec is None:
            _hash(pin, b"0" * 16)  # same work either way, so timing doesn't reveal names
            return False
        now = self.clock()
        if rec["locked_until"] > now:
            raise PermissionError(f"Locked after {MAX_TRIES} wrong PINs. Try again in {int(rec['locked_until'] - now) + 1} s.")
        ok = hmac.compare_digest(_hash(pin, bytes.fromhex(rec["salt"])), rec["hash"])
        if ok:
            rec["fails"] = 0
        else:
            rec["fails"] += 1
            if rec["fails"] >= MAX_TRIES:
                rec["fails"], rec["locked_until"] = 0, now + LOCK_SECONDS
        self._save()
        return ok
