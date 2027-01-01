"""Turn legal/TERMS.md into legal/terms.html (same look as the privacy pages).

    python3 tools/build_legal.py          # write the page
    python3 tools/build_legal.py --check  # fail if the page is out of date (CI)
"""
import pathlib
import sys

import markdown

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "legal" / "TERMS.md"
OUT = ROOT / "legal" / "terms.html"

STYLE = (
    "body{font-family:system-ui,sans-serif;max-width:760px;margin:0 auto;padding:24px 16px 64px;"
    "line-height:1.6;color:#1b1d22;background:#fbfbfa}h1{font-size:28px}h2{font-size:20px;margin-top:2em}"
    "blockquote{background:#fff4d6;border-radius:10px;padding:12px 14px;margin:0}"
    "table{border-collapse:collapse;width:100%;font-size:15px}th,td{border-bottom:1px solid #d9dbe0;"
    "padding:6px 8px;text-align:left;vertical-align:top}a{color:inherit}"
    "body{overflow-wrap:anywhere}@media(max-width:360px){table{font-size:13px}th,td{padding:6px 4px}}"
    "nav a{display:inline-block;padding:12px 0}"
    "@media(prefers-color-scheme:dark){body{background:#121316;color:#eceef2}"
    "blockquote{background:#3a3320}th,td{border-color:#33363d}}"
)


def render() -> str:
    body = markdown.markdown(SRC.read_text(encoding="utf-8"), extensions=["tables"])
    return (
        "<!DOCTYPE html>\n"
        '<html lang="en"><head><meta charset="UTF-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        "<title>Terms of Service — Andre Blake's apps</title>\n"
        '<link rel="icon" type="image/png" href="../07-portfolio-website/favicon.png">\n'
        '<link rel="canonical" href="https://dreco-projects.vercel.app/legal/terms.html">\n'
        '<meta name="description" content="Terms of Service for NorthRoute, Drecoszns, BreakBoard, '
        'CourtCommand, Bandit Breaker, Quotie and Creator Toolkit.">\n'
        f"<style>{STYLE}</style></head>\n<body>\n<main>\n{body}\n</main>\n"
        '<nav><a href="../07-portfolio-website/">All projects</a></nav>\n'
        "</body></html>\n"
    )


def main() -> int:
    html = render()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != html:
            print("legal/terms.html is out of date: run python3 tools/build_legal.py")
            return 1
        print("legal/terms.html is up to date")
        return 0
    OUT.write_text(html, encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
