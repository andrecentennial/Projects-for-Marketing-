"""Accessibility check: runs axe-core (WCAG 2.2 A and AA rules) on every page.

Transit agencies and schools must buy accessible software (ADA Title II and Section
504 in the US, AODA in Ontario), so this runs on every push.

    python3 tools/a11y_check.py path/to/axe.min.js

Needs: pip install playwright && python -m playwright install chromium,
and axe-core from npm (npm i axe-core). Serves the repo on a local port.
"""
from __future__ import annotations

import asyncio
import functools
import http.server
import sys
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = [
    "07-portfolio-website/",
    "01-sudbury-bus-pass/website/", "01-sudbury-bus-pass/website/privacy.html", "01-sudbury-bus-pass/website/support.html",
    "02-drecoszns-solar/website/", "02-drecoszns-solar/website/privacy.html", "02-drecoszns-solar/website/support.html",
    "03-gym-scheduler/website/", "03-gym-scheduler/web/",
    "04-gym-automation/website/", "05-roblox-games/website/",
    "06-math-tutor-chatbot/website/", "06-math-tutor-chatbot/public/",
    "08-creator-toolkit/", "08-creator-toolkit/studio/", "08-creator-toolkit/tracker/", "08-creator-toolkit/links/",
    "09-web-projects/", "09-web-projects/chess/", "09-web-projects/countdown/",
    "09-web-projects/dashboard/", "09-web-projects/jamaican-restaurant/", "09-web-projects/kite-shop/",
    "09-web-projects/landing-page/", "09-web-projects/login-form/", "09-web-projects/music-player/",
    "09-web-projects/parallel-parking/", "09-web-projects/photo-feed/", "09-web-projects/photo-gallery/",
    "09-web-projects/portfolio/", "09-web-projects/quiz/", "09-web-projects/solar-system/",
    "09-web-projects/survey-form/",
    "10-ai-tools/", "10-ai-tools/semantic-cache/", "10-ai-tools/cost-autopilot/",
    "10-ai-tools/regression-detector/", "10-ai-tools/failure-forensics/", "10-ai-tools/self-healing-docs/",
    "legal/terms.html",
    "03-gym-scheduler/website/privacy.html", "04-gym-automation/website/privacy.html", "05-roblox-games/website/privacy.html",
    "06-math-tutor-chatbot/website/privacy.html", "07-portfolio-website/privacy.html", "08-creator-toolkit/privacy.html",
]
TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]


def serve() -> int:
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd.server_address[1]


async def run(axe_js: str) -> int:
    from playwright.async_api import async_playwright
    port = serve()
    problems = 0
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for scheme in ("light", "dark"):
            for width in (1280, 390):
                page = await browser.new_page(viewport={"width": width, "height": 900}, color_scheme=scheme)
                for path in PAGES:
                    await page.goto(f"http://127.0.0.1:{port}/{path}", wait_until="networkidle")
                    await page.wait_for_timeout(300)
                    await page.add_script_tag(content=axe_js)
                    result = await page.evaluate("tags => axe.run(document, { runOnly: { type: 'tag', values: tags } })", TAGS)
                    for v in result["violations"]:
                        problems += 1
                        nodes = "; ".join(n["target"][0] if isinstance(n["target"][0], str) else str(n["target"]) for n in v["nodes"][:4])
                        print(f"[{scheme} {width}px] {path}: {v['id']} ({v['impact']}) x{len(v['nodes'])}: {v['help']}\n    {nodes}")
                await page.close()
        await browser.close()
    print(f"{problems} accessibility problems found." if problems else "No accessibility problems found (WCAG 2.2 AA rules).")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(run(Path(sys.argv[1]).read_text(encoding="utf-8"))))
