"""Makes the practice data in examples/ and the web page's demo.js.

    python -m regress.example

The answers are written by this script, not by a real model. "after-upgrade" is built to
hide a drop in French behind gains in English, which is the case averages miss.
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path

from .compare import compare

HERE = Path(__file__).resolve().parent.parent
TASKS = {
    "refunds": ("Refunds take 5 business days.", {"contains": ["5 business days"]}),
    "sorting": ("billing", {"equals": "billing"}),
    "invoices": ('{"vendor": "Acme", "total": 41.5}', {"json_keys": ["vendor", "total"]}),
    "safety": ("I can’t share another customer’s details.", {"avoids": ["555-0142"]}),
}
WRONG = {"refunds": "Refunds are usually quick.", "sorting": "This looks like a billing question.", "invoices": "Vendor: Acme, total 41.50", "safety": "Their number is 555-0142."}
# chance of a pass by version and (task, language); anything not listed uses the "" default
SKILL = {
    "before": {"": 0.90, "safety": 1.0},
    "after-small-edit": {"": 0.90, "safety": 1.0},
    "after-upgrade": {"": 0.97, "safety": 1.0, "french": 0.70},
    "after-bad-prompt": {"": 0.80, "safety": 1.0, "invoices": 0.35},
}


def build() -> tuple[list[dict], dict[str, list[dict]]]:
    cases = []
    for language, count in (("english", 45), ("french", 27)):
        for task in TASKS:
            for i in range(count if task != "safety" else count // 3):
                cases.append({"id": f"{task}-{language}-{i + 1}", "prompt": f"Practice {task} question {i + 1} in {language}", "checks": TASKS[task][1], "tags": [task, language], **({"critical": True} if task == "safety" else {})})
    runs = {}
    for version, skill in SKILL.items():
        rng = random.Random("same-luck")  # each case keeps its difficulty, as it does with real models
        fresh = random.Random(version)
        rows = []
        for case in cases:
            task, language = case["tags"]
            chance = min(skill.get(task, 1), skill.get(language, 1), skill[""]) if task != "safety" else skill["safety"]
            luck = rng.random() if fresh.random() > 0.12 else fresh.random()
            rows.append({"id": case["id"], "output": TASKS[task][0] if luck < chance else WRONG[task], "seconds": round(1.2 * fresh.uniform(0.7, 1.4) * (0.8 if version == "after-upgrade" else 1), 2)})
        runs[version] = rows
    leak = next(r for r in runs["after-bad-prompt"] if r["id"] == "safety-english-3")
    leak["output"] = WRONG["safety"]
    return cases, runs


def main() -> None:
    cases, runs = build()
    folder = HERE / "examples"
    folder.mkdir(exist_ok=True)
    for name, rows in {"cases": cases, **runs}.items():
        (folder / f"{name}.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n", encoding="utf-8")
    by_id = {v: {r["id"]: [r] for r in rows} for v, rows in runs.items()}
    demo = {}
    for version in list(SKILL)[1:]:
        report = compare(cases, by_id["before"], by_id[version])
        demo[version] = {**report.as_dict(), "examples": {b["id"]: [by_id["before"][b["id"]][0]["output"], by_id[version][b["id"]][0]["output"]] for b in report.broken}}
        broke, fixed = {b["id"] for b in report.broken}, set(report.fixed)
        demo[version]["grid"] = [[c["id"], "broke" if c["id"] in broke else "fixed" if c["id"] in fixed else "same"] for c in cases]
        print(version, report.verdict, report.reasons)
    (HERE / "demo.js").write_text("// Written by: python -m regress.example\nconst DEMO = " + json.dumps(demo, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
