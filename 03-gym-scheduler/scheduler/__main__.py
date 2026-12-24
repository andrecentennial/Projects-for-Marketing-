"""python -m scheduler sample_data/dayforce_export_sample.csv --min-coverage 1
python -m scheduler --facts"""
from __future__ import annotations

import argparse
import csv
import sys
from collections import defaultdict

from . import facts, load_csv, plan_breaks


def main() -> None:
    p = argparse.ArgumentParser(description="Weekly gym schedule with staggered breaks")
    p.add_argument("csv", nargs="?", help="Dayforce schedule export")
    p.add_argument("--facts", action="store_true", help="show why BreakBoard matters: sourced facts, pricing and FAQ")
    p.add_argument("--min-coverage", type=int, default=1, help="people per area that must stay on the floor")
    p.add_argument("--out", help="write the full plan to this CSV file")
    args = p.parse_args()
    if args.facts:
        print(facts.render(facts.load()))
        return
    if not args.csv:
        p.error("give a Dayforce schedule export CSV, or use --facts")

    shifts = load_csv(args.csv)
    plan = plan_breaks(shifts, args.min_coverage)

    by_day = defaultdict(list)
    for s in shifts:
        by_day[s.start.date()].append(s)

    for day in sorted(by_day):
        print(f"\n=== {day:%A %B %d} ===")
        print(f"{'Name':<18}{'Area':<15}{'Shift':<14}Breaks")
        for s in sorted(by_day[day], key=lambda s: (s.role, s.start)):
            br = ", ".join(f"{b.kind} {b.start:%H:%M}-{b.end:%H:%M}" for b in plan.for_employee(s.employee_id, day))
            print(f"{s.name:<18}{s.role:<15}{s.start:%H:%M}-{s.end:%H:%M}  {br or '—'}")

    print("\n" + ("✅ No coverage problems." if not plan.problems else "⚠️  Needs attention:"))
    for msg in plan.problems:
        print("  - " + msg)

    if args.out:
        with open(args.out, "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(["Name", "Employee XRefCode", "Area", "Break", "Start", "End"])
            for b in sorted(plan.breaks, key=lambda b: b.start):
                w.writerow([b.name, b.employee_id, b.role, b.kind, b.start.isoformat(" "), b.end.isoformat(" ")])
        print(f"\nSaved {len(plan.breaks)} breaks to {args.out}")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
