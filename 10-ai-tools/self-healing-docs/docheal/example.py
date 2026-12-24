"""A tiny project whose code changes while its docs don't. Used by the tests and the web page.

    python -m docheal.example
"""
from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

from .heal import heal
from .scan import remember, scan

OLD_CODE = '''"""Weather alerts."""
import argparse
import os

MAX_CITIES = 5


def fetch_forecast(city, days=3):
    """Gets the forecast for one city."""
    key = os.environ["WEATHER_KEY"]
    return {"city": city, "days": days, "key": key}


def send_alert(phone, message, urgent=False):
    """Texts an alert."""
    return f"{phone}: {message}{'!' if urgent else ''}"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--city")
    parser.add_argument("--quiet", action="store_true")
    parser.parse_args()
'''
NEW_CODE = (OLD_CODE.replace("MAX_CITIES = 5", "MAX_CITIES = 20").replace("def fetch_forecast(city, days=3)", "def get_forecast(city, days=3)")
            .replace("send_alert(phone, message, urgent=False)", "send_alert(phone, text, channel, urgent=False)").replace("{message}", "{text}").replace('"--quiet"', '"--silent"')
            .replace("WEATHER_KEY", "FORECAST_API_KEY"))
README = '''# Weather alerts

Get a forecast with `fetch_forecast(city, days=3)`. You can follow up to `MAX_CITIES = 5`.

```python
forecast = fetch_forecast("Kingston", days=2)
send_alert("876-555-0100", "Rain by noon", urgent=True)
```

Put your key in `WEATHER_KEY`, then run it:

```bash
python alerts.py --city Kingston --quiet
```

More in the [setup guide](setup.md).

<!-- docheal:functions alerts.py -->
| Function | What it does |
|---|---|
| `fetch_forecast(city, days=3)` | Gets the forecast for one city. |
| `send_alert(phone, message, urgent=False)` | Texts an alert. |
| `main()` |  |
<!-- /docheal -->
'''


def build(root: Path) -> None:
    """Docs and code agree, then the code moves on."""
    (root / "alerts.py").write_text(OLD_CODE, encoding="utf-8")
    (root / "README.md").write_text(README, encoding="utf-8")
    (root / "setup.md").write_text("# Setup\n\nInstall Python 3.12.\n", encoding="utf-8")
    assert scan(root) == []
    remember(root)
    (root / "alerts.py").write_text(NEW_CODE, encoding="utf-8")
    (root / "docs").mkdir()
    (root / "setup.md").rename(root / "docs" / "setup.md")


def main() -> None:
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        build(root)
        problems = scan(root)
        diff, fixed, left = heal(root, write=True)
        demo = {"old_code": OLD_CODE, "new_code": NEW_CODE, "before": README, "after": (root / "README.md").read_text(encoding="utf-8"),
                "problems": [p.as_dict() for p in problems], "left": [p.as_dict() for p in left]}
    print(diff)
    print(f"{len(fixed)} healed, {len(left)} left for a person:", *[f"\n  line {p.line}: {p.message}" for p in left])
    out = Path(__file__).resolve().parent.parent / "demo.js"
    out.write_text("// Written by: python -m docheal.example\nconst DEMO = " + json.dumps(demo, ensure_ascii=False, separators=(",", ":")).replace("<!--", "\\u003c!--") + ";\n", encoding="utf-8")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
