"""Stagger breaks so each area always keeps enough people on the floor."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta

from .models import DEFAULT_RULES, Break, BreakRule, Shift

STEP = timedelta(minutes=15)
# Ontario ESA s. 20: no more than five hours of work in a row without a 30-minute eating period.
ESA_MAX_STRETCH = timedelta(hours=5)


@dataclass
class BreakPlan:
    breaks: list[Break] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)

    def for_employee(self, employee_id: str, day) -> list[Break]:
        return [b for b in self.breaks if b.employee_id == employee_id and b.start.date() == day]


def on_floor(role: str, start: datetime, end: datetime, shifts: list[Shift], breaks: list[Break]) -> int:
    """Fewest people of `role` working at any moment in [start, end)."""
    lowest = None
    t = start
    while t < end:
        working = {s.employee_id for s in shifts if s.role == role and s.covers(t)}
        working -= {b.employee_id for b in breaks if b.role == role and b.start <= t < b.end}
        lowest = len(working) if lowest is None else min(lowest, len(working))
        t += timedelta(minutes=5)
    return lowest or 0


def plan_breaks(shifts: list[Shift], min_coverage: int | dict[str, int] = 1,
                rules: tuple[BreakRule, ...] = DEFAULT_RULES) -> BreakPlan:
    """Greedy planner.

    For each shift (earliest first) and each break it's owed, try every 15-minute
    slot in the allowed window. Pick the slot that (1) keeps coverage at or above
    the minimum and (2) overlaps the fewest other breaks in the same role.
    If no slot keeps coverage, the break is still placed (breaks are legally
    required) but flagged as a problem for the manager to fix with extra staff.
    """
    plan = BreakPlan()
    need = (lambda role: min_coverage.get(role, 1)) if isinstance(min_coverage, dict) else (lambda role: min_coverage)

    for shift in sorted(shifts, key=lambda s: (s.start, s.role, s.name)):
        for rule in rules:
            if shift.hours < rule.min_shift_hours:
                continue
            length = timedelta(minutes=rule.minutes)
            best, best_score = None, None
            earliest, latest = rule.earliest_after_start, rule.latest_after_start
            if rule.kind == "meal":
                # Late enough that the stretch after the meal is also 5 hours or less. For shifts of
                # 10 to 10.5 hours that is later than usual, up to exactly 5 hours in. Longer ones
                # need a second meal, so they keep the usual time and the ESA check reports them.
                needed = (shift.end - shift.start) - length - ESA_MAX_STRETCH
                if needed <= ESA_MAX_STRETCH:
                    latest = max(latest, needed)
                earliest = min(max(earliest, needed), latest)
            slot = shift.start + earliest
            last = min(shift.start + latest, shift.end - length)
            while slot <= last:
                candidate = Break(shift.employee_id, shift.name, shift.role, rule.kind, slot, rule.minutes)
                if not any(b.employee_id == shift.employee_id and b.overlaps(slot, slot + length) for b in plan.breaks):
                    coverage = on_floor(shift.role, slot, slot + length, shifts, plan.breaks + [candidate])
                    clashes = sum(1 for b in plan.breaks if b.role == shift.role and b.overlaps(slot, slot + length))
                    score = (coverage < need(shift.role), clashes, slot)
                    if best_score is None or score < best_score:
                        best, best_score = candidate, score
                slot += STEP
            if best is None:
                plan.problems.append(f"{shift.name} {shift.start:%a %b %d}: no room for a {rule.kind} break")
                continue
            plan.breaks.append(best)
            if best_score[0]:
                plan.problems.append(
                    f"{shift.start:%a %b %d} {best.start:%H:%M}: {shift.role} drops below "
                    f"{need(shift.role)} on floor during {shift.name}'s {rule.kind} break — add coverage"
                )
    return plan
