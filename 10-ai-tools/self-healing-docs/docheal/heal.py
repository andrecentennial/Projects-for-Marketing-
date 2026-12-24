from __future__ import annotations

import difflib
from pathlib import Path

from .scan import Problem, remember, scan


def heal(root: str | Path, write: bool = False) -> tuple[str, list[Problem], list[Problem]]:
    """Repairs what it can. Returns (diff, repaired, needs a person)."""
    root = Path(root)
    problems = scan(root)
    fixed, left, diff = [], [p for p in problems if p.fix is None], []
    by_file: dict[str, list[Problem]] = {}
    for p in problems:
        if p.fix is not None:
            by_file.setdefault(p.file, []).append(p)
    for file, todo in by_file.items():
        path = root / file
        old = path.read_text(encoding="utf-8")
        lines = old.split("\n")
        # Bottom to top, so earlier line numbers stay right.
        for p in sorted(todo, key=lambda p: -p.line):
            size = p.says.count("\n") + 1
            here = "\n".join(lines[p.line - 1:p.line - 1 + size])
            if p.says not in here:
                left.append(p)
                continue
            lines[p.line - 1:p.line - 1 + size] = here.replace(p.says, p.fix, 1).split("\n")
            fixed.append(p)
        new = "\n".join(lines)
        diff += difflib.unified_diff(old.splitlines(True), new.splitlines(True), f"{file} (now)", f"{file} (healed)", n=1)
        if write and new != old:
            windows = b"\r\n" in path.read_bytes()
            path.write_text(new, encoding="utf-8", newline="\r\n" if windows else "\n")  # keep the file's own line endings
    if write and not left:
        remember(root)  # docs and code agree again, so this becomes the new starting point
    return "".join(diff), fixed, left
