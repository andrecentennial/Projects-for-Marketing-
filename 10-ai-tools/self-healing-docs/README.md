# Self-healing technical documentation

Code changes and the docs get left behind. This compares Markdown docs with the Python code, repairs what has one safe answer, and hands the rest to a person.

**[Try the demo](https://andrecentennial.github.io/Projects-for-Marketing-/10-ai-tools/self-healing-docs/)**

## Use it

Python 3.11 or newer. Nothing to install.

```bash
python -m docheal remember .        # while the docs are right
python -m docheal check .           # exits with 1 if anything is out of date
python -m docheal heal .            # show the repairs
python -m docheal heal . --write    # make them
```

`remember` saves a small `.docheal.json` file. Commit it, so a later rename can be recognised.

## What it finds

| Problem | Repaired? |
|---|---|
| Renamed function | Yes, when one new function has the same arguments and nearly the same body |
| Renamed argument | Yes, when it's the only one that changed |
| Changed signature or default in the text | Yes |
| Old constant, command-line flag or moved file | Yes, when there's one clear match |
| Tables between `docheal` markers | Yes, rebuilt from the code |
| New required argument | No. Only a person knows the right value |
| Changed environment variable | No, but it suggests the new name |

Put a table of functions in your docs that updates itself:

```html
<!-- docheal:functions path/to/file.py -->
<!-- /docheal -->
```

To skip a line, put `<!-- docheal: ignore -->` above it.

## Good to know

- It reads your code but never runs it.
- It ignores functions and flags that were never yours, so mentioning `git push --force` is fine.
- This tool checks the docs of all five AI tools in this repo on every push.

## Limits

- Python code and Markdown docs only.
- It checks names, arguments and values. It can't tell when an explanation has become wrong.
