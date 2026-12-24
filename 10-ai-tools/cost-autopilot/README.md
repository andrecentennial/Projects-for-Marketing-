# LLM cost autopilot

A proxy that sits between your app and the Claude API. It tries cheaper models on a small share of requests, checks their answers, and moves traffic over only when they've proven they can do the job.

**[Try the demo](https://andrecentennial.github.io/Projects-for-Marketing-/10-ai-tools/cost-autopilot/)**

## Use it

Python 3.11 or newer. Nothing to install.

```bash
cp autopilot.example.json autopilot.json    # list your tasks and their checks
export ANTHROPIC_API_KEY=...
python -m autopilot.proxy --config autopilot.json --port 8787
```

Point your app's base URL at `http://127.0.0.1:8787` and add the header `x-autopilot-task: sort-ticket`. Open that address in a browser to see what you've saved.

## How it works

For each kind of task, every cheaper model is in one of three places:

- **On trial:** gets a small share of requests. If a check fails, the request goes straight to your usual model, so the user still gets a good answer.
- **Proven:** its pass rate meets your target with statistical confidence, and it's cheaper even after paying for redos. It gets the traffic.
- **Ruled out:** can't meet the target. It gets another look after 500 requests.

Old results fade, so it notices when a model gets worse. `daily_budget` stops spending for the day. Tasks with no checks are never rerouted, because there'd be no way to know whether the cheaper answer was good.

The try-cheap-then-step-up idea comes from [FrugalGPT](https://arxiv.org/abs/2305.05176) (Chen, Zaharia and Zou, 2023).

## What the simulation shows

`python -m autopilot.simulate` runs 10,000 made-up requests:

| | Cost | Good answers |
|---|---|---|
| Always Opus | $128.37 | 99.0% |
| Always Sonnet | $63.37 | 97.3% |
| Always Haiku | $3.21 | 92.4% |
| Autopilot | $56.36 | 99.3% |

**The prices are real** (checked 2026-12-23, in `autopilot/prices.json`). **The pass rates are invented**, so this shows how the autopilot behaves, not how good any model is. Autopilot edges past always-Opus only because failed checks get a second try.

## Limits

- It's only as good as your checks. The simulation assumes they catch 95% of bad answers.
- It has to read the whole answer before checking it, so streaming isn't supported.
- "Saved" is an estimate: the same tokens at your usual model's price.
- It listens on your own computer only and has no login. Don't expose it to the internet.
- The proxy has been tested against a stand-in for the API, not yet with a live key.
