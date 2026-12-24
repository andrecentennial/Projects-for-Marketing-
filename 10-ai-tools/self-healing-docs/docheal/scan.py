from __future__ import annotations

import ast
import difflib
import json
import os
import re
from dataclasses import asdict, dataclass
from pathlib import Path

from .code import SKIP, Code, Function, read_code

MEMORY = ".docheal.json"
FENCE = re.compile(r"^(\s*)(```+|~~~+)\s*([\w+-]*)")
SPAN = re.compile(r"(?<!`)`([^`\n]+)`(?!`)")
LINK = re.compile(r"!?\[[^\]]*\]\(([^)\s#]+)(?:#[^)]*)?\)")
BLOCK = re.compile(r"<!-- docheal:(\w+) ?(.*?) -->\n(.*?)<!-- /docheal -->", re.S)


@dataclass
class Problem:
    file: str
    line: int
    kind: str
    says: str                   # what the docs say now
    message: str
    fix: str | None = None      # what to put instead, only when there's one safe answer

    def as_dict(self) -> dict:
        return asdict(self)


def doc_files(root: Path):
    for path in sorted(root.rglob("*.md")):
        if not SKIP & set(path.relative_to(root).parts):
            yield path


def remember(root: Path) -> dict:
    """Saves the names and shapes of today's functions, so a later rename can be recognised."""
    code = read_code(root)
    data = {"functions": {n: {"shape": f.shape, "args": f.args, "defaults": f.defaults} for n, f in sorted(code.functions.items())},
            "flags": code.flags, "env": sorted(code.env), "constants": code.constants}
    (root / MEMORY).write_text(json.dumps(data, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    return data


def recall(root: Path) -> dict:
    path = root / MEMORY
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {"functions": {}, "flags": {}, "env": [], "constants": {}}


def scan(root: str | Path) -> list[Problem]:
    root = Path(root)
    code, before, problems = read_code(root), recall(root), []
    for path in doc_files(root):
        problems += scan_text(path.read_text(encoding="utf-8"), path.relative_to(root).as_posix(), code, before, root)
    return problems


def scan_text(text: str, file: str, code: Code, before: dict, root: Path) -> list[Problem]:
    problems: list[Problem] = []
    lines, fence, start, block = text.split("\n"), None, 0, []
    skip = set()  # lines inside generated blocks are checked as a whole
    for m in BLOCK.finditer(text):
        first = text[:m.start()].count("\n") + 1
        if sum(bool(FENCE.match(line)) for line in lines[:first - 1]) % 2:
            continue  # an example inside a code block
        skip.update(range(first, first + m.group().count("\n") + 1))
        fresh = generate(m.group(1), m.group(2).strip(), code)
        if fresh is None:
            problems.append(Problem(file, first, "generated block", m.group().split("\n")[0], f"Can't build “{m.group(1)} {m.group(2)}”. Check the name."))
        elif fresh != m.group(3):
            problems.append(Problem(file, first, "generated block", m.group(), "This table is out of date.", m.group().replace(m.group(3), fresh) if m.group(3) else m.group().replace(" -->\n", " -->\n" + fresh, 1)))
    for n, line in enumerate(lines, 1):
        if n in skip or (n > 1 and "docheal: ignore" in lines[n - 2]):
            continue
        mark = FENCE.match(line)
        if mark and (fence is None or line.strip().startswith(fence[0]) and not mark.group(3)):
            if fence is None:
                fence, start, block = (mark.group(2), mark.group(3).lower()), n, []
            else:
                if fence[1] in ("python", "py"):
                    problems += check_python("\n".join(block), file, start, code, before)
                elif fence[1] in ("bash", "sh", "shell", "console"):
                    problems += [p for i, b in enumerate(block, 1) for p in check_flags(b, file, start + i, code, before)]
                fence = None
            continue
        if fence is not None:
            block.append(line)
            continue
        for span in SPAN.findall(line):
            problems += check_span(span, file, n, code, before)
            problems += check_flags(span, file, n, code, before, bare=True)
        for target in LINK.findall(line):
            if not re.match(r"[a-z]+:|//", target) and not target.startswith("/"):
                here = root / Path(file).parent
                if not (here / target).exists():
                    same = [p for p in root.rglob(Path(target).name) if not SKIP & set(p.relative_to(root).parts)]
                    fix = _relative(same[0], here) if len(same) == 1 and Path(target).name else None
                    problems.append(Problem(file, n, "broken link", target, "This file isn't there" + (", but one with the same name is." if fix else "."), fix))
    return sorted(problems, key=lambda p: p.line)


def _relative(target: Path, here: Path) -> str:
    return Path(os.path.relpath(target, here)).as_posix()


# ---------- Functions ----------
def renamed(name: str, code: Code, before: dict) -> tuple[str | None, str]:
    """The new name of a function that's gone, and how we know.

    Proof means exactly one new function takes the same arguments and has nearly the same body.
    """
    old = before["functions"].get(name) or next((v for k, v in before["functions"].items() if k.split(".")[-1] == name.split(".")[-1]), None)
    if old and old["shape"]:
        same = [f.name for f in code.functions.values() if f.name not in before["functions"] and f.args == old["args"]
                and len(f.shape) > 60 and difflib.SequenceMatcher(None, f.shape, old["shape"], autojunk=False).ratio() > 0.85]
        if len(same) == 1:
            return same[0], "proof"
    close = difflib.get_close_matches(name, code.functions, n=1, cutoff=0.7)
    return (close[0], "guess") if close else (None, "")


def was_ours(name: str, before: dict) -> bool:
    return any(k == name or k.split(".")[-1] == name.split(".")[-1] for k in before["functions"])


def _keep_prefix(written: str, new: str) -> str:
    """client.fetch renamed to Client.get becomes client.get."""
    return f"{written.rsplit('.', 1)[0]}.{new.split('.')[-1]}" if "." in written else new.split(".")[-1]


def check_span(span: str, file: str, line: int, code: Code, before: dict) -> list[Problem]:
    call = re.fullmatch(r"([A-Za-z_][\w.]*)\((.*)\)", span)
    if call:
        try:
            return check_python(span, file, line, code, before, offset=0)
        except SyntaxError:
            return []
    setting = re.fullmatch(r"([A-Z][A-Z0-9_]+) ?= ?(.+)", span)
    if setting and setting.group(1) in code.constants and setting.group(2) != code.constants[setting.group(1)]:
        name, now = setting.group(1), code.constants[setting.group(1)]
        return [Problem(file, line, "old value", span, f"{name} is now {now}.", span.replace(setting.group(2), now))]
    if re.fullmatch(r"[A-Z][A-Z0-9]*(_[A-Z0-9]+)+", span) and span in before["env"] and span not in code.env:
        fresh = code.env - set(before["env"])
        close = list(fresh) if len(fresh) == 1 else difflib.get_close_matches(span, fresh, n=1, cutoff=0.6)
        return [Problem(file, line, "missing setting", span, "The code no longer reads this environment variable." + (f" Did it become {close[0]}?" if close else ""))]
    return []


def check_python(source: str, file: str, line: int, code: Code, before: dict, offset: int = 1) -> list[Problem]:
    source_clean = re.sub(r"^(>>>|\.\.\.) ?", "", source, flags=re.M)
    try:
        tree = ast.parse(source_clean)
    except SyntaxError:
        return []  # a fragment with ... or placeholders
    local = {n.name for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.ClassDef))} | {n.id for n in ast.walk(tree) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}
    problems = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.Call) or not isinstance(node.func, (ast.Name, ast.Attribute)):
            continue
        name = ast.unparse(node.func)
        if not re.fullmatch(r"[\w.]+", name) or name in local or (offset == 0 and node.args and any(isinstance(a, ast.Constant) and a.value is Ellipsis for a in node.args)):
            continue
        at, says = line + offset * node.lineno, ast.get_source_segment(source_clean, node) or name
        function = code.functions.get(name) or (code.find(name) if "." in name else None)
        if function is None:
            if was_ours(name, before) and name.split(".")[-1] not in code.classes:
                new, how = renamed(name, code, before)
                if new:
                    fresh = _keep_prefix(name, new)
                    problems.append(Problem(file, at, "renamed function", name, f"{name} is now {fresh}." if how == "proof" else f"{name} is gone. Did it become {fresh}?", fresh if how == "proof" else None))
                else:
                    problems.append(Problem(file, at, "missing function", name, f"{name} isn't in the code any more."))
            continue
        problems += check_call(node, function, says, file, at, before, signature=offset == 0)
    return problems


def check_call(node: ast.Call, f: Function, says: str, file: str, line: int, before: dict, signature: bool) -> list[Problem]:
    if any(isinstance(a, ast.Starred) for a in node.args) or any(k.arg is None for k in node.keywords):
        return []
    # `connect(host, port=80)` in a sentence describes the function. The same text in a code block calls it.
    if signature and all(isinstance(a, ast.Name) for a in node.args) and node.args:
        shown = [a.id for a in node.args] + [k.arg for k in node.keywords]
        old = before["functions"].get(f.name)
        # Only a value that used to be the default is out of date. Any other value is just an example.
        wrong_default = [k.arg for k in node.keywords if k.arg in f.defaults and old and ast.unparse(k.value) == old["defaults"].get(k.arg) != f.defaults[k.arg]]
        if set(shown) - set(f.args) or set(f.required) - set(shown) or wrong_default:
            if old is None and not set(shown) & set(f.args):
                return []  # probably another function with the same name
            shown_name = says.split("(")[0]
            fresh = shown_name + f.signature[len(f.name):]
            return [Problem(file, line, "changed signature", says, f"{f.name} now takes {', '.join(f.args) or 'nothing'}.", fresh)]
        return []
    if signature and not node.args and not node.keywords:
        return []  # `connect()` is just how people write a function's name
    problems, given = [], {k.arg for k in node.keywords}
    for k in node.keywords:
        if k.arg not in f.args and not f.star_kwargs:
            new = _new_argument(k.arg, f, before)
            fix = re.sub(rf"\b{re.escape(k.arg)}(\s*=)", rf"{new}\1", says, count=1) if new else None
            close = difflib.get_close_matches(k.arg, [a for a in f.args if a not in given], n=1, cutoff=0.5)
            problems.append(Problem(file, line, "wrong argument", says, f"{f.name} has no “{k.arg}”" + (f". It's called “{new}” now." if new else f". Did you mean “{close[0]}”?" if close else "."), fix))
    if problems:
        return problems
    positional = [a for a in f.args if a not in f.keyword_only]
    if len(node.args) > len(positional) and not f.star_args:
        return [Problem(file, line, "wrong argument", says, f"{f.name} takes {len(positional)} plain {'argument' if len(positional) == 1 else 'arguments'}, but this passes {len(node.args)}.")]
    missing = [a for a in f.required if a not in given and a not in positional[:len(node.args)]]
    if missing:
        return [Problem(file, line, "missing argument", says, f"{f.name} also needs {', '.join(missing)}.")]
    return []


def _new_argument(old: str, f: Function, before: dict) -> str | None:
    """Same position, and exactly one name changed: that's a rename."""
    was = before["functions"].get(f.name)
    if not was or old not in was["args"] or len(was["args"]) != len(f.args):
        return None
    changed = [(a, b) for a, b in zip(was["args"], f.args) if a != b]
    return changed[0][1] if len(changed) == 1 and changed[0][0] == old else None


# ---------- Command-line flags ----------
def check_flags(text: str, file: str, line: int, code: Code, before: dict, bare: bool = False) -> list[Problem]:
    problems = []
    for flag in re.findall(r"(?<![\w-])--[a-z][\w-]*", text):
        if flag in code.flags or flag not in before["flags"]:
            continue  # only complain about flags that were ours, since docs mention other tools too
        fresh = [f for f in code.flags if f not in before["flags"]]
        close = difflib.get_close_matches(flag, fresh, n=1, cutoff=0.5)
        only = len(fresh) == 1 and bool(close)
        problems.append(Problem(file, line, "old flag", flag, f"{flag} is gone." + (f" {'It is' if only else 'Maybe'} {close[0]} now." if close else ""), close[0] if only else None))
    return problems


# ---------- Generated blocks ----------
def generate(what: str, target: str, code: Code) -> str | None:
    """<!-- docheal:functions path/to/file.py --> or <!-- docheal:signature name -->"""
    if what == "signature":
        f = code.functions.get(target)
        return f"```python\n{f.signature}\n```\n" if f else None
    if what == "functions":
        found = [f for f in code.functions.values() if f.file == target and not f.name.split(".")[-1].startswith("_")]
        if not found:
            return None
        return "| Function | What it does |\n|---|---|\n" + "".join(f"| `{f.signature}` | {f.summary.replace('|', chr(92) + '|')} |\n" for f in found)
    return None
