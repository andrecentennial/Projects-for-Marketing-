"""
    python -m regress ask cases.jsonl --model claude-sonnet-5-6 --out before.jsonl --runs 3
    python -m regress compare cases.jsonl before.jsonl after.jsonl

compare exits with 1 when it finds a regression, so it can stop a deploy.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

from .compare import compare


def read(path: str) -> list[dict]:
    rows = []
    for n, line in enumerate(Path(path).read_text(encoding="utf-8").splitlines(), 1):
        if line.strip():
            try:
                rows.append(json.loads(line))
            except ValueError:
                sys.exit(f"{path} line {n} isn't valid JSON.")
    return rows


def answers(path: str) -> dict[str, list[dict]]:
    grouped: dict[str, list[dict]] = {}
    for row in read(path):
        grouped.setdefault(row["id"], []).append(row)
    return grouped


def ask(args) -> None:
    key = os.environ.get("ANTHROPIC_API_KEY") or sys.exit("Set ANTHROPIC_API_KEY first.")
    system = Path(args.system).read_text(encoding="utf-8") if args.system else None
    cases = read(args.cases)
    with open(args.out, "w", encoding="utf-8") as out:
        for i, case in enumerate(cases, 1):
            for _ in range(args.runs):
                body = {"model": args.model, "max_tokens": args.max_tokens, "messages": [{"role": "user", "content": case["prompt"]}], **({"system": system} if system else {})}
                request = urllib.request.Request("https://api.anthropic.com/v1/messages", json.dumps(body).encode(), {"content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01"})
                began = time.perf_counter()
                with urllib.request.urlopen(request, timeout=300) as reply:
                    data = json.load(reply)
                text = "".join(p.get("text", "") for p in data["content"] if p["type"] == "text")
                out.write(json.dumps({"id": case["id"], "output": text, "seconds": round(time.perf_counter() - began, 2)}, ensure_ascii=False) + "\n")
            print(f"\r{i} of {len(cases)} cases", end="", file=sys.stderr)
    print(file=sys.stderr)


def main() -> None:
    parser = argparse.ArgumentParser(prog="regress", description="Find real regressions between two models or prompts")
    commands = parser.add_subparsers(dest="command", required=True)
    a = commands.add_parser("ask", help="collect answers from a Claude model")
    a.add_argument("cases")
    a.add_argument("--model", required=True, help="model to ask")
    a.add_argument("--system", help="file with the system prompt")
    a.add_argument("--out", required=True, help="where to save answers")
    a.add_argument("--runs", type=int, default=1, help="times to ask each case")
    a.add_argument("--max-tokens", type=int, default=2000, help="longest answer allowed")
    c = commands.add_parser("compare", help="compare two sets of answers")
    for name in ("cases", "before", "after"):
        c.add_argument(name)
    c.add_argument("--alpha", type=float, default=0.05, help="how often to accept a false alarm")
    c.add_argument("--json", action="store_true", help="print JSON instead of Markdown")
    args = parser.parse_args()
    if args.command == "ask":
        return ask(args)
    try:
        report = compare(read(args.cases), answers(args.before), answers(args.after), alpha=args.alpha)
    except ValueError as problem:
        print(problem, file=sys.stderr)
        sys.exit(2)
    print(json.dumps(report.as_dict(), indent=2) if args.json else report.markdown())
    sys.exit(1 if report.verdict == "fail" else 0)


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
