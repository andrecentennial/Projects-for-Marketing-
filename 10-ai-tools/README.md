# AI tools

Five small Python tools for the problems you meet after the AI demo works. Each one has tests, a write-up of its limits and a demo page. They use only Python's standard library, so there's nothing to install.

**[Open the demos](https://andrecentennial.github.io/Projects-for-Marketing-/10-ai-tools/)**

| Tool | The problem | What it does |
|---|---|---|
| [Semantic cache](semantic-cache/) | Paying again for the same question in different words | Learns when an old answer is safe to reuse, within an error limit you set |
| [Cost autopilot](cost-autopilot/) | Using the most expensive model for everything | Tries cheaper models on a few requests, checks the work, and moves over when they've proven it |
| [Regression detector](regression-detector/) | Not knowing if a new model or prompt is worse | Tells a real drop from bad luck, in every group of questions |
| [Failure forensics](failure-forensics/) | A bad answer with no clue which step caused it | Works back through the steps to the cause, then replays with it corrected |
| [Self-healing docs](self-healing-docs/) | Docs left behind when code changes | Finds what's out of date, repairs the safe ones, flags the rest |

## Run the tests

```bash
for tool in */tests; do (cd "$(dirname "$tool")" && python -m unittest); done
```

The demo pages show real output from the tools, saved in each `demo.js`. The traffic, questions and faults in them are made up, and each page says so.
