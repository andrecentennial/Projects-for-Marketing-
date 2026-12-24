# Semantic cache for LLM APIs

People ask the same thing in different words. This cache spots that and reuses the answer, so you don't pay for it twice. It learns, question by question, when reuse is safe.

**[Try the demo](https://andrecentennial.github.io/Projects-for-Marketing-/10-ai-tools/semantic-cache/)**

## Use it

Python 3.11 or newer. Nothing to install.

```python
from semcache import SemanticCache

cache = SemanticCache("cache.db", max_error=0.02)
answer, result = cache.ask("How do I reset my password?", call_my_llm, scope="support-v3")
```

`call_my_llm` is any function that takes the question and returns the answer. Put anything that changes the answer in `scope`: the model, the prompt version, the customer. Scopes never share answers.

## How it decides

1. **Same words?** Reuse the answer.
2. **About one person or right now?** ("Where's my order?") Never cached.
3. **Similar, but a number, name or "not" differs?** Never reused.
4. **Similar?** Each cached question keeps a record of whether reuse was right. It keeps asking the model until that record is good enough for your `max_error`, then rechecks less and less often.

Step 4 follows the idea in [vCache](https://arxiv.org/abs/2502.03771) (Schroeder et al., ICLR 2026). This is a small independent version, not the authors' code.

## What the test shows

`python -m semcache.bench` sends 3,000 simulated support questions, with typos and filler, to this cache and to the usual approach: one fixed similarity cut-off.

| | Answered from cache | Wrong answers |
|---|---|---|
| Fixed cut-off 0.70 | 78.7% | 6.17% |
| Fixed cut-off 0.80 | 64.2% | 3.20% |
| Fixed cut-off 0.85 | 55.8% | 0.70% |
| This cache, 2% limit | 46.6% | 1.77% |
| This cache, 5% limit | 61.3% | 3.70% |

A perfectly chosen cut-off (0.85 here) does better. The catch is that you can only find that number by labelling your own traffic, and picking 0.80 instead makes four times the mistakes. With this cache you choose the error limit, and it stayed under it.

## Limits

- The built-in embedder only sees shared words. For real use, pass a trained one: `HTTPEmbedder(url, model)` works with any `/v1/embeddings` server.
- By default two answers count as the same only if the text matches. Real models reword themselves, so pass `same=` a function that asks a small model.
- Search is a plain loop, fine up to tens of thousands of entries.
- The error limit relies on past traffic looking like future traffic.
