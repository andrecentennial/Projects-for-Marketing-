"""python -m forensics trace.json [more.json ...]   finds the cause in each saved trace"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .investigate import investigate, patterns


def main() -> None:
    parser = argparse.ArgumentParser(prog="forensics", description="Find the step that made an AI pipeline fail")
    parser.add_argument("traces", nargs="+", help="trace files saved from a Recorder")
    parser.add_argument("--json", action="store_true", help="print JSON")
    args = parser.parse_args()
    traces = [json.loads(Path(p).read_text(encoding="utf-8")) for p in args.traces]
    if args.json:
        return print(json.dumps([investigate(t).as_dict() for t in traces], indent=2, ensure_ascii=False))
    for path, trace in zip(args.traces, traces):
        print(f"{path}\n{investigate(trace).text()}")
    if len(traces) > 1:
        print("Most common causes")
        for g in patterns(traces):
            print(f"  {g['count']} x {g['step']}: {g['kind']}")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
