from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta


@dataclass(frozen=True)
class Shift:
    name: str
    employee_id: str
    start: datetime
    end: datetime
    role: str

    @property
    def hours(self) -> float:
        return (self.end - self.start).total_seconds() / 3600

    def covers(self, moment: datetime) -> bool:
        return self.start <= moment < self.end


@dataclass(frozen=True)
class Break:
    employee_id: str
    name: str
    role: str
    kind: str  # "meal" or "rest"
    start: datetime
    minutes: int

    @property
    def end(self) -> datetime:
        return self.start + timedelta(minutes=self.minutes)

    def overlaps(self, start: datetime, end: datetime) -> bool:
        return self.start < end and start < self.end


@dataclass(frozen=True)
class BreakRule:
    """One break type. Defaults follow Ontario's ESA: a 30-minute eating period
    so nobody works more than 5 hours straight. Rest breaks are employer policy —
    change these to match your workplace."""
    kind: str
    minutes: int
    min_shift_hours: float          # shift must be at least this long to get the break
    earliest_after_start: timedelta  # can't start before this point in the shift
    latest_after_start: timedelta    # must start by this point


DEFAULT_RULES = (
    BreakRule("meal", 30, 5.0, timedelta(hours=2), timedelta(hours=4, minutes=30)),
    BreakRule("rest", 15, 7.0, timedelta(hours=5, minutes=30), timedelta(hours=6, minutes=45)),
)
