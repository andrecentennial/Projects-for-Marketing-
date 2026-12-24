"""
    python -m docheal remember .     save what the code looks like while the docs are right
    python -m docheal check .        list what's out of date (exits with 1 if anything is)
    python -m docheal heal .         show the repairs
    python -m docheal heal . --write make them
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .heal import heal
from .scan import remember, scan


def main() -> None:
    parser = argparse.ArgumentParser(prog="docheal", description="Keep Markdown docs matching Python code")
    parser.add_argument("command", choices=["remember", "check", "heal"])
    parser.add_argument("folder", nargs="?", default=".")
    parser.add_argument("--write", action="store_true", help="save the repairs instead of only showing them")
    parser.add_argument("--json", action="store_true", help="print problems as JSON")
    args = parser.parse_args()
    if args.command == "remember":
        print(f"Remembered {len(remember(Path(args.folder))['functions'])} functions.")
        return
    if args.command == "check":
        problems = scan(args.folder)
        if args.json:
            print(json.dumps([p.as_dict() for p in problems], indent=2, ensure_ascii=False))
        else:
            for p in problems:
                print(f"{p.file}:{p.line}: {p.message}{' (can be healed)' if p.fix else ''}")
            print(f"{len(problems)} out of date, {sum(p.fix is not None for p in problems)} can be healed." if problems else "Docs match the code.")
        sys.exit(1 if problems else 0)
    diff, fixed, left = heal(args.folder, args.write)
    print(diff, end="")
    print(f"{'Healed' if args.write else 'Can heal'} {len(fixed)}. {len(left)} need a person.")
    for p in left:
        print(f"  {p.file}:{p.line}: {p.message}")
    sys.exit(1 if left else 0)


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
