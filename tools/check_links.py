"""Check that every source link on the sites still works (links rot over time).

    python3 tools/check_links.py

Reads every https link in website/content.json files and links/links.json.
Runs monthly on GitHub. A dead source makes a fact look made up, so replace it
with a working page (or a web.archive.org copy) when this reports one.
Some sites block automated checks (403/429); those are reported as warnings.
"""
from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "Mozilla/5.0 (compatible; link-check; +https://github.com/andrecentennial/Projects-for-Marketing-)"


def urls() -> dict[str, list[str]]:
    found: dict[str, list[str]] = {}

    def walk(obj, where):
        if isinstance(obj, dict):
            for v in obj.values():
                walk(v, where)
        elif isinstance(obj, list):
            for v in obj:
                walk(v, where)
        elif isinstance(obj, str) and obj.startswith("https://") and "andrecentennial.github.io" not in obj and "dreco-projects.vercel.app" not in obj:
            found.setdefault(obj, []).append(where)

    for f in [*ROOT.glob("0*/website/content.json"), ROOT / "08-creator-toolkit" / "links" / "links.json"]:
        walk(json.loads(f.read_text(encoding="utf-8")), str(f.relative_to(ROOT)))
    return found


def check(url: str) -> tuple[str, int | str]:
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(url, method=method, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=20) as r:
                return url, r.status
        except urllib.error.HTTPError as e:
            if method == "HEAD" and e.code in (403, 405, 429, 501):
                continue
            return url, e.code
        except Exception as e:  # DNS, timeout, TLS
            if method == "GET":
                return url, type(e).__name__
    return url, "unknown"


def main() -> int:
    found = urls()
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(check, found))
    dead = [(u, s) for u, s in results if not (isinstance(s, int) and s < 400) and s not in (401, 403, 429)]
    blocked = [(u, s) for u, s in results if s in (401, 403, 429)]
    for u, s in blocked:
        print(f"WARNING {s} (site blocks automated checks; open it by hand): {u}")
    for u, s in dead:
        print(f"DEAD    {s}: {u}\n        used in {', '.join(sorted(set(found[u])))}")
    print(f"Checked {len(results)} links: {len(dead)} dead, {len(blocked)} to check by hand.")
    return 1 if dead else 0


if __name__ == "__main__":
    sys.exit(main())
