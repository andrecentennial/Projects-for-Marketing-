"""Decides which model gets each request, and learns from how it went.

For every kind of task, each cheaper model is on trial, proven or ruled out:

  on trial    gets a small share of requests. A failed check goes straight to your usual
              model, so the user still gets a good answer.
  proven      we're confident its pass rate meets your target, and that it's cheaper even
              after paying for the retries. It gets the traffic.
  ruled out   we're confident it can't meet the target. It's left alone for a while.

Old results fade, so a model that gets better or worse is noticed. The idea of trying a
cheap model and stepping up on failure comes from FrugalGPT (Chen, Zaharia and Zou, 2023).
"""
from __future__ import annotations

import math
import random
from dataclasses import dataclass, field

from .prices import PriceList


def pass_rate_range(passed: float, total: float, z: float = 1.96) -> tuple[float, float]:
    """Wilson interval: the range the true pass rate is probably in."""
    if total <= 0:
        return 0.0, 1.0
    rate, spread = passed / total, z * z / total
    middle = (rate + spread / 2) / (1 + spread)
    half = z * math.sqrt(rate * (1 - rate) / total + spread / (4 * total)) / (1 + spread)
    return max(0.0, middle - half), min(1.0, middle + half)


@dataclass
class Record:
    passed: float = 0.0
    total: float = 0.0
    spent: float = 0.0
    skipped: int = 0

    def add(self, ok: bool, cost: float, memory: int) -> None:
        if self.total >= memory:  # fade old results instead of keeping them forever
            self.passed, self.total, self.spent = self.passed / 2, self.total / 2, self.spent / 2
        self.passed += ok
        self.total += 1
        self.spent += cost


@dataclass
class Choice:
    model: str
    why: str
    fallback: str | None = None


@dataclass
class Autopilot:
    """
    pilot = Autopilot(usual="claude-opus-5-6", cheaper=["claude-haiku-5-5", "claude-sonnet-5-6"], target=0.95)
    choice = pilot.choose("extract-invoice")
    """
    usual: str
    cheaper: list[str]
    target: float = 0.95            # share of a cheaper model's answers that must pass your checks
    trial_share: float = 0.1        # share of requests used for trials
    daily_budget: float | None = None
    memory: int = 400
    retry_after: int = 500          # requests before a ruled-out model gets another look
    prices: PriceList = field(default_factory=PriceList)
    rng: random.Random = field(default_factory=random.Random)

    def __post_init__(self) -> None:
        for model in [self.usual, *self.cheaper]:
            if model not in self.prices.models:
                raise ValueError(f"No price for {model}. Add it to prices.json.")
        self.cheaper = self.prices.cheapest_first(self.cheaper)
        self.records: dict[tuple[str, str], Record] = {}
        self.today, self.spent_today = "", 0.0

    def record(self, task: str, model: str) -> Record:
        return self.records.setdefault((task, model), Record())

    def standing(self, task: str, model: str) -> str:
        r = self.record(task, model)
        low, high = pass_rate_range(r.passed, r.total)
        if high < self.target:
            return "ruled out"
        return "proven" if low >= self.target - 0.03 and r.passed / max(r.total, 1) >= self.target and self._pays_off(task, model) else "on trial"

    def _pays_off(self, task: str, model: str) -> bool:
        """Cheaper on average, once you count redoing the failures on the usual model?"""
        cheap, usual = self.record(task, model), self.record(task, self.usual)
        if not usual.total:
            return True
        usual_cost = usual.spent / usual.total
        return cheap.spent / cheap.total + (1 - cheap.passed / cheap.total) * usual_cost < usual_cost

    def choose(self, task: str) -> Choice:
        if self.daily_budget is not None and self.spent_today >= self.daily_budget:
            raise OverBudget(f"Today's ${self.daily_budget:.2f} budget is used up.")
        on_trial = None
        for model in self.cheaper:
            standing = self.standing(task, model)
            if standing == "proven":
                if on_trial and self.rng.random() < self.trial_share:
                    return Choice(on_trial, "trial", self.usual)
                return Choice(model, "proven", self.usual)
            if standing == "ruled out":
                r = self.record(task, model)
                r.skipped += 1
                if r.skipped >= self.retry_after:
                    self.records[(task, model)] = Record()  # models change, so look again
            elif on_trial is None:
                on_trial = model
        if on_trial and self.rng.random() < self.trial_share:
            return Choice(on_trial, "trial", self.usual)
        return Choice(self.usual, "usual")

    def report(self, task: str, model: str, ok: bool, cost: float, day: str = "") -> None:
        if day != self.today:
            self.today, self.spent_today = day, 0.0
        self.spent_today += cost
        self.record(task, model).add(ok, cost, self.memory)


class OverBudget(RuntimeError):
    pass
