# Model regression detector

You changed a prompt or moved to a new model, and the score went from 91% to 90%. Is that bad luck or a real problem? This tells you, and it finds drops that the average hides.

**[Try the demo](https://andrecentennial.github.io/Projects-for-Marketing-/10-ai-tools/regression-detector/)**

## Use it

Python 3.11 or newer. Nothing to install.

```bash
python -m regress ask cases.jsonl --model claude-opus-5-6 --out before.jsonl --runs 3
python -m regress ask cases.jsonl --model claude-sonnet-5-6 --out after.jsonl --runs 3
python -m regress compare cases.jsonl before.jsonl after.jsonl
```

`compare` exits with 1 when something got worse, so it can stop a deploy. Try it now with the practice data:

```bash
python -m regress compare examples/cases.jsonl examples/before.jsonl examples/after-upgrade.jsonl
```

A case is one line of JSON:

```json
{"id": "refund-1", "prompt": "How long do refunds take?", "checks": {"contains": ["5 business days"]}, "tags": ["refunds", "english"], "critical": true}
```

Checks: `equals`, `contains`, `avoids`, `matches`, `json_keys`, `max_words`.

## How it decides

- **Question by question.** Both versions answer the same cases, and only the ones where they disagree matter. That's McNemar's exact test. With several runs per case it uses a sign-flip test on pass rates.
- **Every group too.** Each tag is tested, with Holm's correction so that checking many groups doesn't cause false alarms.
- **Must-pass cases.** If a case marked `critical` breaks, that's a fail, whatever the statistics say.
- **Honest about doubt.** A dip that could be luck is reported as that, with a range for the real change.

A 2026 paper, [When LLMs get significantly worse](https://arxiv.org/abs/2602.10144), covers this kind of test in depth.

## Limits

- The practice answers in `examples/` are written by a script, not by a real model.
- Checks are rules. For open-ended writing you'd add a judge model.
- Few cases can only reveal big drops. The report includes the smallest drop it could have seen.
