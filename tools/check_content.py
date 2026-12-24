"""Check every website/content.json before it goes live.

    python3 tools/check_content.py

Fails (exit 1) on mistakes that would break a page or mislead a reader:
  - invalid JSON or a missing required field
  - a fact with no source link, or a link that isn't https
  - a banner link that isn't https, a #section or a relative path
Warns (exit 0) when content needs a human look:
  - lastUpdated older than reviewEveryDays (default 180)
  - a fact whose data is more than 18 months old
    (mark a historical record that stays true with "evergreen": true)
"""
from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TODAY = date.today()


def parse(d: str, where: str, errors: list) -> date | None:
    try:
        return date.fromisoformat(d)
    except (TypeError, ValueError):
        errors.append(f"{where}: date {d!r} must be YYYY-MM-DD")
        return None


def check(path: Path) -> tuple[list, list]:
    errors, warnings = [], []
    name = str(path.relative_to(ROOT))
    try:
        c = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        return [f"{name}: invalid JSON ({e})"], []

    updated = parse(c.get("lastUpdated"), f"{name} lastUpdated", errors)
    review = int(c.get("reviewEveryDays", 180))
    if updated and (TODAY - updated).days > review:
        warnings.append(f"{name}: last updated {updated}, more than {review} days ago. Review the page and bump lastUpdated.")

    b = c.get("banner")
    if b:
        if not b.get("text"):
            errors.append(f"{name} banner: text is required (or delete the banner)")
        url = b.get("linkUrl", "")
        if url and not (url.startswith("https://") or url.startswith("#") or url.startswith("./") or url.startswith("../")):
            errors.append(f"{name} banner: linkUrl must be https://, #section or a relative path")

    for i, st in enumerate(c.get("stats", [])):
        where = f"{name} stats[{i}] ({st.get('value', '?')})"
        for key in ("value", "label", "source", "url", "asOf"):
            if not st.get(key):
                errors.append(f"{where}: missing {key}")
        if st.get("url") and not st["url"].startswith("https://"):
            errors.append(f"{where}: source url must start with https://")
        as_of = parse(st.get("asOf"), where, errors) if st.get("asOf") else None
        if as_of and not st.get("evergreen") and (TODAY - as_of).days > 548:
            warnings.append(f"{where}: data is from {as_of}. Look for a newer figure.")

    for i, p in enumerate(c.get("plans", [])):
        for key in ("name", "price", "detail"):
            if not p.get(key):
                errors.append(f"{name} plans[{i}]: missing {key}")
    for i, f in enumerate(c.get("faq", [])):
        if not f.get("q") or not f.get("a"):
            errors.append(f"{name} faq[{i}]: needs both q and a")
    return errors, warnings


def main() -> int:
    errors, warnings = [], []
    files = sorted(ROOT.glob("0*/website/content.json"))
    for f in files:
        e, w = check(f)
        errors += e
        warnings += w
    for w in warnings:
        print("WARNING " + w)
    for e in errors:
        print("ERROR   " + e)
    print(f"Checked {len(files)} files: {len(errors)} errors, {len(warnings)} warnings.")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
