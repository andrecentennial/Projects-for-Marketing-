"""Working back from a bad result to the step that caused it.

Each step is checked against rules that need no AI: did the call have its arguments, did an
error get ignored, did a number appear from nowhere? Several steps usually look guilty,
because one mistake spoils everything after it. The cause is the earliest problem that the
final answer actually depends on, and that no later step put right.

The approach (check rules step by step, keep the evidence, then find the first
unrecovered failure) follows Microsoft Research's AgentRx. This version swaps its AI judge
for fixed rules, so it's free and repeatable, but it can't see mistakes of meaning.
"""
from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass

KINDS = {
    "system failure": "A tool or service broke.",
    "ignored error": "A step carried on after bad news.",
    "invalid call": "A step was called with missing or wrong arguments.",
    "nothing found": "A search came back empty and the answer didn't say so.",
    "invented detail": "A detail appeared that isn't in anything the step was given.",
    "cut off": "The model ran out of room before finishing.",
    "lost detail": "Something the user asked for was dropped on the way.",
    "broken format": "Output that should be JSON isn't.",
}
HEDGES = re.compile(r"\b(couldn.?t find|could not find|no (results|information|record)|not (sure|able|available)|don.?t (know|have)|unable)\b", re.I)
BAD_NEWS = re.compile(r"\b(error|failed|exception|timed? ?out|unauthori[sz]ed|forbidden|not found|rate limit|5\d\d|40[0-9])\b", re.I)
DETAIL = re.compile(r"\$?\d[\d,]*(?:\.\d+)?%?|\b[A-Z]{2,}-?\d+\b")
EASY = {str(n) for n in range(0, 11)} | {"24", "100"}  # small numbers are often counting, not facts


@dataclass
class Finding:
    step: str
    kind: str
    evidence: str
    certain: float


@dataclass
class Verdict:
    cause: Finding | None
    path: list[str]             # how the problem reached the answer
    spoiled: list[str]          # every step downstream of the cause
    findings: list[Finding]     # everything suspicious, in order
    harmless: list[Finding]     # problems the answer didn't depend on, or that were put right
    try_this: str

    def as_dict(self) -> dict:
        return {**asdict(self), "evidence": strength(self.cause.certain) if self.cause else None}

    def text(self) -> str:
        if not self.cause:
            return "No rule was broken. The mistake may be one of meaning, so read the steps or ask a model to judge them.\n"
        lines = [f"Cause: {self.cause.step} ({self.cause.kind}, {strength(self.cause.certain)} evidence)", f"  {self.cause.evidence}", f"  How it spread: {' > '.join(self.path)}", f"  Try: {self.try_this}"]
        others = [f for f in self.findings if f is not self.cause]
        if others:
            lines += ["", "Also noticed"] + [f"  {f.step}: {f.kind}{' (did no harm)' if f in self.harmless else ''}. {f.evidence}" for f in others]
        return "\n".join(lines) + "\n"


def strength(certain: float) -> str:
    """The weights in this file are judgement calls, not measured odds, so show them as words."""
    return "strong" if certain >= 0.85 else "good" if certain >= 0.7 else "some"


def _text(value) -> str:
    return value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)


def _details(text: str) -> set[str]:
    return {re.sub(r"[$,%]", "", d).rstrip(".") for d in DETAIL.findall(text)} - EASY


def _empty(value) -> bool:
    return value in (None, "", [], {}) or (isinstance(value, dict) and bool(value) and all(v in (None, [], "", {}) for v in value.values()))


def check_step(step: dict, request: str, known: str) -> list[Finding]:
    """known is everything that existed before this step ran."""
    found = []
    note = lambda kind, evidence, certain: found.append(Finding(step["id"], kind, evidence, certain))
    given, out = _text(step["input"]), step["output"]
    for name, want in step.get("needs", {}).items():
        value = step["input"].get(name)
        if value is None or value == "":
            note("invalid call", f"“{name}” was missing.", 0.95)
        elif type(value).__name__ != want:
            note("invalid call", f"“{name}” should be {want} but was {type(value).__name__}: {value!r}.", 0.9)
    if step["error"]:
        if not any(f.kind == "invalid call" for f in found):
            note("system failure", f"{step['error']} after {step['tries']} {'try' if step['tries'] == 1 else 'tries'}.", 0.95)
        return found
    if step["kind"] == "tool":
        if isinstance(out, dict) and (out.get("error") or str(out.get("status", "")).startswith(("4", "5"))):
            note("system failure", f"The tool returned an error: {_text(out)[:120]}", 0.9)
        missing = _details(given) - _details(known) - _details(request)
        if missing:
            note("invented detail", f"Called with {', '.join(sorted(missing))}, which appears nowhere earlier.", 0.85)
    if step["kind"] == "retrieval" and _empty(out):
        note("nothing found", f"Nothing came back for {given[:90]}.", 0.6)
    if step["kind"] == "llm":
        text = _text(out)
        if isinstance(out, dict) and out.get("stop_reason") == "max_tokens":
            note("cut off", "The model stopped at its length limit.", 0.9)
        if step.get("expects") == "json" and isinstance(out, str):
            try:
                json.loads(out)
            except ValueError:
                note("broken format", f"Not valid JSON: {text[:80]}", 0.9)
        missing = _details(text) - _details(given)
        if missing:
            note("invented detail", f"{', '.join(sorted(missing))} isn't in anything it was given.", 0.8)
        if not HEDGES.search(text):
            bad = [k for k, v in step["input"].items() if _bad_news(v)]
            blank = [k for k, v in step["input"].items() if _empty(v)]
            if bad:
                note("ignored error", f"“{bad[0]}” held an error, but the answer doesn't mention it.", 0.7)
            elif blank:
                note("nothing found", f"“{blank[0]}” was empty, but it answered anyway.", 0.65)
    wanted = _details(request)
    if step["kind"] in ("step", "llm") and wanted and wanted & _details(given) and step.get("passes_on"):
        lost = (wanted & _details(given)) - _details(_text(out))
        if lost:
            note("lost detail", f"{', '.join(sorted(lost))} was in the request but not in what this step passed on.", 0.8)
    return found


def _bad_news(value) -> bool:
    if isinstance(value, dict):
        return bool(value.get("error")) or str(value.get("status", "")).startswith(("4", "5"))
    return isinstance(value, str) and len(value) < 300 and bool(BAD_NEWS.search(value))


ADVICE = {
    "system failure": "retry with a pause, then tell the user it's unavailable.",
    "ignored error": "stop, or tell the model plainly that this step failed.",
    "invalid call": "check arguments before the call, and ask again if one is missing.",
    "nothing found": "widen the search, and have the answer say when nothing was found.",
    "invented detail": "have the step quote its source, and reject details that aren't in it.",
    "cut off": "raise the length limit, or split the work into smaller parts.",
    "lost detail": "pass the original request along with the rewritten one.",
    "broken format": "ask for structured output, and check it before moving on.",
}


def investigate(trace: dict) -> Verdict:
    steps = trace["steps"]
    by_id = {s["id"]: s for s in steps}
    request, known, findings = _text(trace["request"]), "", []
    for step in steps:
        findings += check_step(step, request, known)
        known += " " + _text(step["input"]) + " " + _text(step["output"])

    # Which steps did the answer depend on? Follow the data backwards from the last step.
    last = next((s for s in reversed(steps) if s["error"]), None) if trace.get("error") else None
    last = last or next((s for s in reversed(steps) if _text(s["output"]) == _text(trace["output"])), steps[-1] if steps else None)
    used, queue = set(), [last["id"]] if last else []
    while queue:
        id_ = queue.pop()
        if id_ not in used:
            used.add(id_)
            queue += [i for i in by_id[id_]["from"] if i in by_id]

    harmless = [f for f in findings if f.step not in used or _put_right(f, steps)]
    guilty = [f for f in findings if f not in harmless]
    order = {s["id"]: i for i, s in enumerate(steps)}
    cause = min(guilty, key=lambda f: (order[f.step], -f.certain), default=None)
    if not cause:
        return Verdict(None, [], [], findings, harmless, "")
    spoiled, path = _downstream(cause.step, steps), _path(cause.step, last["id"], by_id)
    agree = sum(f.step in spoiled for f in guilty)  # later trouble that this cause explains
    cause = Finding(cause.step, cause.kind, cause.evidence, round(min(0.98, cause.certain + 0.04 * agree), 2))
    findings = [cause if (f.step, f.kind) == (cause.step, cause.kind) else f for f in findings]
    return Verdict(cause, path, spoiled, findings, harmless, ADVICE[cause.kind])


def _put_right(finding: Finding, steps: list[dict]) -> bool:
    """The same step ran again later, and that time it worked."""
    start = next(i for i, s in enumerate(steps) if s["id"] == finding.step)
    return any(s["name"] == steps[start]["name"] and not s["error"] and not _empty(s["output"]) and not _bad_news(s["output"]) for s in steps[start + 1:]) and finding.kind in ("system failure", "nothing found", "invalid call")


def _downstream(id_: str, steps: list[dict]) -> list[str]:
    spoiled = {id_}
    for step in steps:
        if spoiled & set(step["from"]):
            spoiled.add(step["id"])
    return [s["id"] for s in steps if s["id"] in spoiled and s["id"] != id_]


def _path(start: str, end: str, by_id: dict) -> list[str]:
    paths, seen = [[end]], {end}
    while paths:
        path = paths.pop(0)
        if path[0] == start:
            return path
        for i in by_id[path[0]]["from"]:
            if i in by_id and i not in seen:
                seen.add(i)
                paths.append([i, *path])
    return [start, end] if start != end else [start]


def patterns(traces: list[dict]) -> list[dict]:
    """Groups many failures by cause, so you can fix the most common one first."""
    groups: dict[tuple, dict] = {}
    for n, trace in enumerate(traces):
        cause = investigate(trace).cause
        name = (cause.step.split("#")[0], cause.kind) if cause else ("unknown", "no rule broken")
        group = groups.setdefault(name, {"step": name[0], "kind": name[1], "count": 0, "runs": []})
        group["count"] += 1
        group["runs"].append(n)
    return sorted(groups.values(), key=lambda g: -g["count"])
