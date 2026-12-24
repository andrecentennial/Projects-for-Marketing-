from __future__ import annotations

from collections import Counter, defaultdict
from dataclasses import asdict, dataclass, field

from .checks import grade
from .stats import change_range, holm, mcnemar, sign_flip, smallest_visible_drop

ORDER = {"pass": 0, "warn": 1, "fail": 2}


@dataclass
class Group:
    name: str
    cases: int
    before: float
    after: float
    broke: int
    fixed: int
    p: float
    verdict: str = "pass"


@dataclass
class Report:
    verdict: str
    reasons: list[str]
    overall: Group
    low: float
    high: float
    visible: float
    groups: list[Group]
    broken: list[dict]
    fixed: list[str]
    failing_checks: dict[str, int]
    speed: dict = field(default_factory=dict)

    def as_dict(self) -> dict:
        return asdict(self)

    def markdown(self) -> str:
        o = self.overall
        title = {"pass": "No regression found", "warn": "Look before you ship", "fail": "Regression found"}[self.verdict]
        lines = [f"## {title}", "", *[f"- {r}" for r in self.reasons], "",
                 f"Pass rate {o.before:.1%} to {o.after:.1%} on {o.cases} cases. The real change is probably between {self.low:+.1%} and {self.high:+.1%}.", "",
                 "| Group | Cases | Before | After | Broke | Fixed | Adjusted p |", "|---|---|---|---|---|---|---|"]
        lines += [f"| {'**' + g.name + '**' if g.verdict == 'fail' else g.name} | {g.cases} | {g.before:.0%} | {g.after:.0%} | {g.broke} | {g.fixed} | {g.p:.3f} |" for g in self.groups]
        if self.broken:
            lines += ["", "### Newly broken", ""] + [f"- `{b['id']}`{' **must pass**' if b['critical'] else ''}: failed {', '.join(b['failed'])}" for b in self.broken[:15]]
            if len(self.broken) > 15:
                lines.append(f"- and {len(self.broken) - 15} more")
        if self.speed:
            lines += ["", *[f"- {name}: {a:.4g} to {b:.4g} ({(b / a - 1):+.0%})" for name, (a, b) in self.speed.items()]]
        return "\n".join(lines) + "\n"


def compare(cases: list[dict], before: dict[str, list[dict]], after: dict[str, list[dict]], alpha: float = 0.05, slower_ok: float = 0.25) -> Report:
    """
    cases    [{"id", "checks": {...}, "tags": [...], "critical": true}]
    before   {case id: [{"output", "seconds", "cost"}, ...]}, one entry for each time it was run
    """
    missing = [c["id"] for c in cases if not before.get(c["id"]) or not after.get(c["id"])]
    if missing:
        raise ValueError(f"No answer from both versions for: {', '.join(missing[:5])}{' and more' if len(missing) > 5 else ''}")
    if not cases:
        raise ValueError("There are no cases to compare.")

    rows = []
    for case in cases:
        a = [not grade(r["output"], case["checks"]) for r in before[case["id"]]]
        failures = [grade(r["output"], case["checks"]) for r in after[case["id"]]]
        b = [not f for f in failures]
        rows.append({"case": case, "a": sum(a) / len(a), "b": sum(b) / len(b), "failed": Counter(x for f in failures for x in f)})

    def group(name: str, members: list[dict]) -> Group:
        broke, fixed = sum(r["b"] < r["a"] for r in members), sum(r["b"] > r["a"] for r in members)
        once = all(r["a"] in (0, 1) and r["b"] in (0, 1) for r in members)
        p = mcnemar(broke, fixed) if once else sign_flip([r["a"] - r["b"] for r in members])
        return Group(name, len(members), _mean(r["a"] for r in members), _mean(r["b"] for r in members), broke, fixed, p)

    overall = group("everything", rows)
    tagged = defaultdict(list)
    for r in rows:
        for tag in r["case"].get("tags", []):
            tagged[tag].append(r)
    groups = [group(tag, members) for tag, members in sorted(tagged.items())]
    adjusted = holm({g.name: g.p for g in groups})
    verdict, reasons = "pass", []

    def flag(level: str, reason: str) -> None:
        nonlocal verdict
        verdict = max(verdict, level, key=ORDER.get)
        reasons.append(reason)

    if overall.p < alpha:
        overall.verdict = "fail"
        flag("fail", f"Overall pass rate fell from {overall.before:.1%} to {overall.after:.1%}, more than chance explains.")
    for g in groups:
        alone, g.p = g.p, adjusted[g.name]
        if g.p < alpha:
            g.verdict = "fail"
            flag("fail", f"“{g.name}” fell from {g.before:.0%} to {g.after:.0%}" + (", hidden by a steady overall score." if overall.verdict == "pass" else "."))
        elif alone < alpha and overall.verdict == "pass":
            g.verdict = "warn"
            flag("warn", f"“{g.name}” went from {g.before:.0%} to {g.after:.0%}. With {len(groups)} groups checked, that could be luck, so add cases there.")
    # A "must pass" case fails the build if most of its runs used to pass and most now don't.
    for r in rows:
        if r["case"].get("critical") and r["a"] >= 0.5 > r["b"]:
            flag("fail", f"“{r['case']['id']}” must always pass, and it broke.")
    if verdict == "pass" and overall.after < overall.before:
        flag("warn" if overall.p < 0.2 else "pass", f"Pass rate dipped from {overall.before:.1%} to {overall.after:.1%}, but that could be chance. {'Add cases or runs to be sure.' if overall.p < 0.2 else ''}".strip())

    speed = {}
    for name in ("seconds", "cost"):
        a = [r[name] for c in cases for r in before[c["id"]] if name in r]
        b = [r[name] for c in cases for r in after[c["id"]] if name in r]
        if a and b and _median(a) > 0:
            speed[f"Typical {name}"] = (_median(a), _median(b))
            if _median(b) > _median(a) * (1 + slower_ok):
                flag("warn", f"Typical {name} went up {_median(b) / _median(a) - 1:.0%}.")
    if not reasons:
        reasons.append("Nothing got worse by more than chance.")
    low, high = change_range([(r["a"], r["b"]) for r in rows])
    broken = [{"id": r["case"]["id"], "critical": bool(r["case"].get("critical")), "failed": [n for n, _ in r["failed"].most_common()], "tags": r["case"].get("tags", [])} for r in rows if r["b"] < r["a"]]
    broken.sort(key=lambda b: not b["critical"])
    return Report(verdict, reasons, overall, low, high, smallest_visible_drop(len(rows), (overall.broke + overall.fixed) / len(rows)), groups, broken,
                  [r["case"]["id"] for r in rows if r["b"] > r["a"]], dict(sum((r["failed"] for r in rows if r["b"] < r["a"]), Counter()).most_common()), speed)


def _mean(values) -> float:
    values = list(values)
    return sum(values) / len(values)


def _median(values: list[float]) -> float:
    s, n = sorted(values), len(values)
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2
