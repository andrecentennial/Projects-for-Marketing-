"""Write tests/fixtures/sample_plan.json from the Python planner.

The web planner (web/planner.js) is tested against this file, so both versions
must give the same plan. Re-run after changing the algorithm:
    python3 -m tests.make_fixture
"""
import json
from pathlib import Path

from scheduler import load_csv, plan_breaks

ROOT = Path(__file__).resolve().parent.parent


def build() -> dict:
    plan = plan_breaks(load_csv(ROOT / "sample_data" / "dayforce_export_sample.csv"), min_coverage=1)
    return {
        "breaks": [[b.name, b.kind, b.start.strftime("%Y-%m-%d %H:%M"), b.minutes] for b in plan.breaks],
        "problems": plan.problems,
    }


if __name__ == "__main__":
    (ROOT / "tests" / "fixtures" / "sample_plan.json").write_text(json.dumps(build(), indent=1) + "\n", encoding="utf-8")
    print("wrote tests/fixtures/sample_plan.json")
