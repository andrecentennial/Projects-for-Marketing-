# Failure forensics for AI pipelines

When an AI pipeline gives a bad answer, the mistake usually happened a few steps before anyone could see it. This records each step, works back to the one that caused the trouble, and lets you replay the run with that step corrected.

**[Try the demo](https://andrecentennial.github.io/Projects-for-Marketing-/10-ai-tools/failure-forensics/)**

## Use it

Python 3.11 or newer. Nothing to install.

```python
from forensics import Recorder, investigate

rec = Recorder()

@rec.step("get_order", kind="tool", needs={"order_id": str}, retries=2)
def get_order(order_id): ...

with rec.run("Refund order A-4417") as run:
    run.output = my_pipeline(run.request)

print(investigate(run.trace).text())
```

```text
Cause: get_order#1 (system failure, strong evidence)
  The tool returned an error: {"status": 503, "error": "service unavailable"}
  How it spread: get_order#1 > decide#1 > write_reply#1
  Try: retry with a pause, then tell the user it's unavailable.
```

To test the theory, replay with a corrected output: `rec.run(request, overrides={"get_order": good_order})`.

Saved traces work too: `python -m forensics trace1.json trace2.json` also counts the most common causes.

## How it works

1. Every step is checked against rules: missing arguments, ignored errors, empty searches, numbers that appear from nowhere, cut-off output, dropped details.
2. It follows the data backwards from the answer to see which steps mattered.
3. The cause is the earliest problem the answer depended on that no later step put right.

The approach follows [AgentRx](https://www.microsoft.com/en-us/research/blog/systematic-debugging-for-ai-agents-introducing-the-agentrx-framework) from Microsoft Research, with fixed rules in place of its AI judge. That makes it free and repeatable.

## How well it does

It names the right step and the right kind of failure in all 27 test runs (9 planted faults, 3 requests each). **Read that with care:** I planted the faults and wrote the rules, so it's a check that the tool works, not a score for real pipelines. Published studies on real agent failures report much lower accuracy.

## Limits

- It can't see mistakes of meaning, such as a wrong conclusion from correct facts.
- "Invented detail" compares numbers and codes, so a correctly calculated total can be flagged.
- It follows data by matching values between steps. A step that rewrites everything can break the trail.
