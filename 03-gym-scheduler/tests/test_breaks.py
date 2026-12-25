import unittest
from datetime import datetime
from pathlib import Path

from scheduler import Shift, load_csv, plan_breaks
from scheduler.breaks import on_floor

SAMPLE = Path(__file__).parent.parent / "sample_data" / "dayforce_export_sample.csv"


def shift(name, start, end, role="Front Desk", day="2026-12-21"):
    return Shift(name, name, datetime.fromisoformat(f"{day}T{start}"), datetime.fromisoformat(f"{day}T{end}"), role)


class BreakPlanTests(unittest.TestCase):
    def test_two_people_same_shift_never_break_together(self):
        shifts = [shift("A", "06:00", "14:00"), shift("B", "06:00", "14:00")]
        plan = plan_breaks(shifts, min_coverage=1)
        self.assertEqual(plan.problems, [])
        a = [b for b in plan.breaks if b.employee_id == "A"]
        b = [b for b in plan.breaks if b.employee_id == "B"]
        for x in a:
            for y in b:
                self.assertFalse(x.overlaps(y.start, y.end), f"{x} overlaps {y}")

    def test_eight_hour_shift_gets_meal_and_rest(self):
        plan = plan_breaks([shift("A", "06:00", "14:00"), shift("B", "06:00", "14:00")])
        kinds = sorted(b.kind for b in plan.breaks if b.employee_id == "A")
        self.assertEqual(kinds, ["meal", "rest"])

    def test_meal_starts_before_five_hours(self):
        plan = plan_breaks([shift("A", "06:00", "14:00"), shift("B", "06:00", "14:00")])
        meal = next(b for b in plan.breaks if b.employee_id == "A" and b.kind == "meal")
        self.assertLessEqual(meal.start, datetime(2026, 12, 21, 11, 0))

    def test_ten_and_a_half_hours_has_exactly_one_legal_meal_time(self):
        meal = next(b for b in plan_breaks([shift("A", "08:00", "18:30")], 0).breaks if b.kind == "meal")
        self.assertEqual(meal.start.strftime("%H:%M"), "13:00")

    def test_short_shift_gets_no_break(self):
        plan = plan_breaks([shift("A", "06:00", "10:00")])
        self.assertEqual(plan.breaks, [])

    def test_solo_worker_flagged_when_coverage_impossible(self):
        plan = plan_breaks([shift("A", "06:00", "14:00")], min_coverage=1)
        self.assertTrue(plan.breaks, "break must still be given")
        self.assertTrue(any("add coverage" in p for p in plan.problems))

    def test_roles_are_independent(self):
        shifts = [shift("A", "06:00", "14:00", "Front Desk"), shift("B", "06:00", "14:00", "Fitness Floor")]
        plan = plan_breaks(shifts, min_coverage={"Front Desk": 0, "Fitness Floor": 0})
        self.assertEqual(plan.problems, [])

    def test_sample_week_flags_only_the_real_gap(self):
        # Tuesday: Aisha leaves the front desk at 11:00, so Jordan is alone 11:00-14:00.
        # His rest break can't be covered — the planner must say so, and nothing else.
        shifts = load_csv(SAMPLE)
        plan = plan_breaks(shifts, min_coverage=1)
        self.assertEqual(len(plan.problems), 1)
        self.assertIn("Jordan Reid", plan.problems[0])
        for b in plan.breaks:
            if b.name != "Jordan Reid" or b.kind != "rest":
                self.assertGreaterEqual(on_floor(b.role, b.start, b.end, shifts, plan.breaks), 1, str(b))


if __name__ == "__main__":
    unittest.main()
