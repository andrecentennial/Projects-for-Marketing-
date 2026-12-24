"""Compares this cache with one fixed similarity cut-off, on practice support questions.

    python -m semcache.bench          print the table
    python -m semcache.bench --web    also rewrite demo.js for the web page

The questions are written for this test and the traffic is simulated, so the numbers show
how the methods behave, not what your app will save.
"""
from __future__ import annotations

import json
import random
import sys
from pathlib import Path

from .cache import Hit, SemanticCache
from .decide import recheck_chance
from .embed import LexicalEmbedder, dot
from .guards import conflict

# Each line is one intent: every phrasing on it should get the same answer.
# Neighbouring lines are often traps: close wording, different answer.
INTENTS = [line.strip().split(" | ") for line in """
How do I reset my password? | I forgot my password, how do I reset it? | password reset steps please | What's the way to reset a password | reset password help
How do I change my email address? | I want to change the email on my account | change email address steps | update my email address
How do I change my delivery address? | I want to change the delivery address on my account | change delivery address steps | update my delivery address
How do I cancel my subscription? | cancel subscription please | I want to cancel my subscription, how? | steps to cancel a subscription
How do I pause my subscription? | pause subscription please | I want to pause my subscription, how? | steps to pause a subscription
How long does shipping take? | shipping time? | How many days does shipping take | what is the shipping time
How much does shipping cost? | shipping cost? | How much is the shipping cost | what is the shipping price and cost
How long does a refund take? | refund time? | How many days does a refund take | when does a refund arrive, how long does it take
How do I request a refund? | request a refund please | I want to request a refund | steps to request a refund
What is the return window for 30 day trials? | return window on 30 day trials | 30 day trials: what's the return window
What is the return window for 60 day trials? | return window on 60 day trials | 60 day trials: what's the return window
Do you ship to Canada? | is shipping to Canada available | can you ship orders to Canada
Do you ship to Jamaica? | is shipping to Jamaica available | can you ship orders to Jamaica
How do I enable dark mode? | enable dark mode please | where do I enable dark mode in settings
How do I disable dark mode? | disable dark mode please | where do I disable dark mode in settings
Can I use two discount codes? | use two discount codes together | are two discount codes allowed on one order
Where do I enter a discount code? | enter a discount code where | which page do I enter the discount code on
What payment methods do you accept? | accepted payment methods | which payment methods are accepted
How do I update my payment method? | update payment method | I want to update the payment method on file
How do I export my data? | export my data please | steps to export all my data
How do I delete my data? | delete my data please | steps to delete all my data
How do I contact support? | contact support | what's the best way to contact support
What are your support hours? | support hours | which hours is support open
Is there a student discount? | student discount available | do students get a discount
Is there a military discount? | military discount available | do military members get a discount
""".strip().splitlines()]


def traffic(n: int, seed: int = 7) -> list[tuple[str, int]]:
    """Popular intents come up far more often than rare ones, as in real support queues."""
    rng = random.Random(seed)
    order = list(range(len(INTENTS)))
    rng.shuffle(order)
    weights = [1 / (order.index(i) + 2) for i in range(len(INTENTS))]
    picks = rng.choices(range(len(INTENTS)), weights, k=n)
    before = ["", "", "", "quick question: ", "sorry to bother you, ", "on my phone, ", "new customer here. ", "urgent!! ", "my boss asked: ", "second time asking, "]
    after = ["", "", "", " thanks", " asap", " for my account", " on the website", " (using the app)", " before Friday", " for a friend"]

    def typo(text: str) -> str:
        if rng.random() > 0.3 or len(text) < 12:
            return text
        i = rng.randrange(3, len(text) - 3)
        return text[:i] + text[i + 1] + text[i] + text[i + 2:]  # two letters swapped
    return [(rng.choice(before) + typo(rng.choice(INTENTS[i])) + rng.choice(after), i) for i in picks]


def run_fixed(stream, threshold: float) -> dict:
    """The usual approach: reuse the nearest answer whenever it's above one cut-off."""
    embed = LexicalEmbedder()
    entries: list[tuple[list[float], int]] = []
    hits = wrong = 0
    for question, intent in stream:
        v = embed(question)
        s, found = max(((dot(v, e), i) for e, i in entries), default=(-1, None))
        if s >= threshold:
            hits += 1
            wrong += found != intent
        else:
            entries.append((v, intent))
    return {"hit_rate": hits / len(stream), "wrong": wrong / len(stream)}


def run_verified(stream, max_error: float) -> dict:
    cache = SemanticCache(max_error=max_error, rng=random.Random(1))
    hits = wrong = 0
    timeline = []
    for n, (question, intent) in enumerate(stream, 1):
        answer, result = cache.ask(question, lambda _: f"answer {intent}")
        if isinstance(result, Hit):
            hits += 1
            wrong += answer != f"answer {intent}"
        if n % (len(stream) // 40) == 0:
            timeline.append(round(hits / n, 4))
    return {"hit_rate": hits / len(stream), "wrong": wrong / len(stream), "timeline": timeline}


def main() -> None:
    stream = traffic(3000)
    fixed = [{"threshold": t / 100, **run_fixed(stream, t / 100)} for t in range(50, 100, 5)]
    verified = [{"max_error": e, **run_verified(stream, e)} for e in (0.01, 0.02, 0.05)]
    print("Fixed cut-off      answered from cache   wrong answers")
    for r in fixed:
        print(f"  {r['threshold']:.2f}             {r['hit_rate']:>8.1%}              {r['wrong']:>6.2%}")
    print("Learned per question")
    for r in verified:
        print(f"  limit {r['max_error']:.0%}         {r['hit_rate']:>8.1%}              {r['wrong']:>6.2%}")
    if "--web" in sys.argv:
        embed = LexicalEmbedder()
        questions = [q for group in INTENTS for q in group]
        vectors = [embed(q) for q in questions]
        owner = [i for i, group in enumerate(INTENTS) for _ in group]
        pairs = {}
        for i, q in enumerate(questions):  # what the page shows when you pick a question
            near = sorted(((round(dot(vectors[i], vectors[j]), 3), j) for j in range(len(questions)) if j != i), reverse=True)[:5]
            pairs[i] = [[s, j, conflict(q, questions[j])] for s, j in near]
        learning = [[n, round(recheck_chance(0.8, [(0.8, True)] * n, 0.02), 3)] for n in range(0, 61, 2)]
        for r in fixed + verified:
            r["hit_rate"], r["wrong"] = round(r["hit_rate"], 4), round(r["wrong"], 4)
        data = {"requests": len(stream), "fixed": fixed, "verified": verified, "questions": questions, "owner": owner, "near": pairs, "learning": learning}
        out = Path(__file__).resolve().parent.parent / "demo.js"
        out.write_text("// Written by: python -m semcache.bench --web\nconst DEMO = " + json.dumps(data, separators=(",", ":")) + ";\n", encoding="utf-8")
        print("Wrote", out.name)


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
