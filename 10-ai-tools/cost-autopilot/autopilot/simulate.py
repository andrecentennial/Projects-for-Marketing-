"""Practice traffic, to see how the autopilot behaves before trusting it with real money.

    python -m autopilot.simulate          print a comparison
    python -m autopilot.simulate --web    also rewrite demo.js for the web page

Prices are real. How often each model gets each task right is MADE UP for this simulation
and says nothing about the real models. Only your own checks on your own traffic can.
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path

from .policy import Autopilot
from .prices import PriceList

HAIKU, SONNET, OPUS = "claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6"
# task: share of traffic, input tokens, output tokens, invented pass rate per model
TASKS = {
    "sort-ticket": (0.45, 600, 8, {HAIKU: 0.985, SONNET: 0.992, OPUS: 0.995}),
    "extract-invoice": (0.25, 2500, 180, {HAIKU: 0.90, SONNET: 0.985, OPUS: 0.992}),
    "summarise-call": (0.20, 6000, 350, {HAIKU: 0.975, SONNET: 0.985, OPUS: 0.99}),
    "write-sql": (0.10, 3000, 500, {HAIKU: 0.62, SONNET: 0.86, OPUS: 0.96}),
}
CAUGHT = 0.95  # share of bad answers that the checks notice


def run(plan: str, n: int = 10_000, target: float = 0.95, seed: int = 4) -> dict:
    rng = random.Random(seed)
    prices = PriceList()
    pilot = Autopilot(OPUS, [HAIKU, SONNET], target=target, rng=random.Random(seed + 1))
    cost = good = 0.0
    line, mix = [], {t: {HAIKU: 0, SONNET: 0, OPUS: 0} for t in TASKS}
    for i in range(1, n + 1):
        task = rng.choices(list(TASKS), [t[0] for t in TASKS.values()])[0]
        _, tokens_in, tokens_out, skill = TASKS[task]
        usage = {"input_tokens": int(tokens_in * rng.uniform(0.6, 1.4)), "output_tokens": max(1, int(tokens_out * rng.uniform(0.6, 1.4)))}

        def call(model: str) -> tuple[bool, bool]:
            nonlocal cost
            price = prices.cost(model, usage)
            cost += price
            right = rng.random() < skill[model]
            passed = right or rng.random() > CAUGHT
            pilot.report(task, model, passed, price)
            return right, passed

        if plan == "autopilot":
            choice = pilot.choose(task)
            model = choice.model
            right, passed = call(model)
            if not passed and choice.fallback:
                model = choice.fallback
                right, _ = call(model)
        else:
            model = plan
            right, _ = call(model)
        mix[task][model] += 1
        good += right
        if i % (n // 50) == 0:
            line.append(round(cost, 4))
    return {"cost": round(cost, 2), "good": round(good / n, 4), "line": line, "mix": mix,
            "standing": {t: {m: pilot.standing(t, m) for m in (HAIKU, SONNET)} for t in TASKS} if plan == "autopilot" else None}


def main() -> None:
    plans = {"Always Haiku": run(HAIKU), "Always Sonnet": run(SONNET), "Always Opus": run(OPUS), "Autopilot": run("autopilot")}
    opus = plans["Always Opus"]["cost"]
    print(f"{'10,000 simulated requests':<28}{'cost':>9}{'saved':>8}{'good answers':>15}")
    for name, r in plans.items():
        print(f"{name:<28}{'$' + format(r['cost'], '.2f'):>9}{1 - r['cost'] / opus:>8.0%}{r['good']:>14.1%}")
    if "--web" in sys.argv:
        prices = PriceList()
        data = {"plans": plans, "targets": {str(t): run("autopilot", target=t / 100) for t in (80, 85, 90, 95, 97, 99)}, "tasks": {t: [v[0], v[1], v[2]] for t, v in TASKS.items()},
                "prices": {m: [prices.models[m]["input"], prices.models[m]["output"]] for m in (HAIKU, SONNET, OPUS)}, "checked": prices.checked, "source": prices.source}
        out = Path(__file__).resolve().parent.parent / "demo.js"
        out.write_text("// Written by: python -m autopilot.simulate --web\nconst DEMO = " + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
        print("Wrote", out.name)


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
