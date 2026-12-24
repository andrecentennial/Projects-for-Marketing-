"""A small support assistant that can be broken on purpose, to test the detective.

    python -m forensics.example

The "models" are plain functions, so every run is repeatable. We know which step was
broken each time, which lets us mark the detective's answers right or wrong.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from .investigate import investigate, patterns
from .record import Recorder

ORDERS = {"A-4417": {"item": "Kettle", "price": 64.5, "days_ago": 12}, "A-5120": {"item": "Desk lamp", "price": 38.25, "days_ago": 41}, "A-6033": {"item": "Backpack", "price": 89.99, "days_ago": 3}}
POLICY = [{"title": "Refunds", "text": "Refunds are allowed within 30 days of delivery. Money returns in 5 business days."}]

# name: (the step we break, what kind of failure that is, plain description)
FAULTS = {
    "search finds nothing": ("find_policy", "nothing found", "The policy search returns no documents."),
    "order service is down": ("get_order", "system failure", "The order tool answers with a 503 error, and nobody checks."),
    "order service crashes": ("get_order", "system failure", "The order tool raises an exception three times."),
    "model invents an order number": ("read_request", "invented detail", "The first step reads the wrong order number."),
    "model drops the order number": ("read_request", "lost detail", "The first step forgets to pass the order number on."),
    "price is made up": ("decide", "invented detail", "The decision step quotes a price that isn't in the order."),
    "decision is cut short": ("decide", "cut off", "The decision step hits its length limit."),
    "final reply adds a promise": ("write_reply", "invented detail", "The last step promises a 25% voucher that no one offered."),
    "search fails, then works": ("write_reply", "invented detail", "The first search is empty but the retry works. The real fault is the voucher at the end."),
}


def assistant(message: str, fault: str | None = None, overrides: dict | None = None) -> dict:
    rec = Recorder()
    attempts = {"find": 0}

    @rec.step("read_request", kind="llm")
    def read_request(message):
        order = re.search(r"A-\d{4}", message).group()
        if fault == "model invents an order number":
            order = "A-6033" if order != "A-6033" else "A-4417"
        return {"intent": "refund", "order_id": None if fault == "model drops the order number" else order}

    @rec.step("find_policy", kind="retrieval")
    def find_policy(topic):
        attempts["find"] += 1
        if fault == "search finds nothing" or (fault == "search fails, then works" and attempts["find"] == 1):
            return []
        return list(POLICY)

    @rec.step("get_order", kind="tool", needs={"order_id": str}, retries=2)
    def get_order(order_id, request):
        if fault == "order service crashes":
            raise TimeoutError("order service did not answer")
        if fault == "order service is down":
            return {"status": 503, "error": "service unavailable"}
        return dict(ORDERS.get(order_id, {"status": 404, "error": "no such order"}))

    @rec.step("decide", kind="llm")
    def decide(order, policy):
        price, days = order.get("price", 0), order.get("days_ago", 0)
        if fault == "price is made up":
            price = 149.0
        if fault == "decision is cut short":
            return {"text": "The order is inside the", "stop_reason": "max_tokens"}
        allowed = days <= 30
        return {"text": f"{'Approve' if allowed else 'Decline'} the refund of ${price}. Bought {days} days ago.", "stop_reason": "end_turn"}

    @rec.step("write_reply", kind="llm")
    def write_reply(decision, policy):
        extra = " We've added a 25% voucher too." if fault in ("final reply adds a promise", "search fails, then works") else ""
        return f"Hi! {decision['text']}{extra}"

    with rec.run(message, overrides) as run:
        request = read_request(message)
        policy = find_policy(request["intent"])
        if not policy and fault == "search fails, then works":
            policy = find_policy("refund policy")
        order = get_order(request["order_id"], request)
        run.output = write_reply(decide(order, policy), policy)
    for step in run.steps:
        if step["name"] == "read_request":
            step["passes_on"] = True
    return run.trace


MESSAGES = ["I'd like a refund for order A-4417 please", "Refund order A-5120, it broke", "Can I return A-6033 for a refund?"]


def score() -> tuple[int, int, list]:
    right, rows = 0, []
    for fault, (step, kind, _) in FAULTS.items():
        for message in MESSAGES:
            cause = investigate(assistant(message, fault)).cause
            ok = bool(cause) and cause.step.split("#")[0] == step and cause.kind == kind
            right += ok
            rows.append((fault, message, ok, cause and f"{cause.step} {cause.kind}"))
    return right, len(rows), rows


def main() -> None:
    right, total, rows = score()
    print(f"Found the broken step and the kind of failure in {right} of {total} runs")
    for fault, message, ok, got in rows:
        if not ok:
            print(f"  missed: {fault} / {message}: said {got}")
    healthy = {s["name"]: s["output"] for s in assistant(MESSAGES[0])["steps"]}
    cases = []
    for fault, (step, _, about) in FAULTS.items():
        trace = assistant(MESSAGES[0], fault)
        verdict = investigate(trace)
        for s in trace["steps"]:
            s["seconds"] = 0  # keeps the file the same on every run
        cases.append({"name": fault, "about": about, "trace": trace, "verdict": verdict.as_dict(), "fixed": assistant(MESSAGES[0], fault, {verdict.cause.step.split("#")[0]: healthy[verdict.cause.step.split("#")[0]]})["output"]})
    demo = {"cases": cases, "right": right, "total": total, "patterns": patterns([c["trace"] for c in cases]), "healthy": assistant(MESSAGES[0])["output"]}
    out = Path(__file__).resolve().parent.parent / "demo.js"
    out.write_text("// Written by: python -m forensics.example\nconst DEMO = " + json.dumps(demo, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
