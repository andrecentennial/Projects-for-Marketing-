"""Print the "Why this matters" facts, plans and FAQ from content.json.

The website's content.json is the single source of truth; tools/sync_content.py copies
it next to this file so the command works offline.
"""
from __future__ import annotations

import json
import textwrap
from pathlib import Path

CONTENT = Path(__file__).resolve().parent / "content.json"


def load(path: Path = CONTENT) -> dict:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def render(content: dict, width: int = 78) -> str:
    wrap = lambda text, indent="  ": textwrap.fill(text, width, initial_indent=indent, subsequent_indent=indent)
    out = ["WHY THIS MATTERS", ""]
    for st in content.get("stats", []):
        out.append(f"  {st.get('value', '')}")
        out.append(wrap(st.get("label", ""), "    "))
        src = f"Source: {st.get('source', '')}"
        if st.get("asOf"):
            src += f" (data as of {st['asOf']})"
        out.append(wrap(src, "    "))
        if st.get("url"):
            out.append(f"    {st['url']}")
        out.append("")
    if content.get("plans"):
        out.append("PLANS")
        for p in content["plans"]:
            out.append(wrap(f"{p.get('name')}: {p.get('price')}. {p.get('detail', '')}"))
        out.append("")
    if content.get("faq"):
        out.append("QUESTIONS PEOPLE ASK")
        for f in content["faq"]:
            out.append(wrap("Q: " + f.get("q", "")))
            out.append(wrap("A: " + f.get("a", ""), "     "))
        out.append("")
    if content.get("lastUpdated"):
        out.append(f"Last updated {content['lastUpdated']}")
    return "\n".join(out)
