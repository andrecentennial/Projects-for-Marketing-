"""Opens every page at the screen sizes of real devices and reports what breaks.

    python3 tools/device_check.py                      # Chrome
    python3 tools/device_check.py webkit firefox       # Safari's engine and Firefox

On each device it checks that the page loads without script errors, doesn't scroll
sideways, keeps every control on screen and reachable, and has readable text. Then it uses
the pages that matter most. Exits 1 if anything fails. Needs: pip install playwright
"""
from __future__ import annotations

import asyncio
import functools
import http.server
import re
import sys
import threading
from pathlib import Path

from playwright.async_api import TimeoutError as PlaywrightTimeout, async_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from a11y_check import PAGES  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
VERBOSE = "--verbose" in sys.argv

# name: width, height, touch
DEVICES = {
    "folded phone": (280, 653, True),
    "small phone": (320, 568, True),
    "phone": (390, 844, True),
    "phone on its side": (740, 360, True),
    "tablet": (768, 1024, True),
    "tablet on its side": (1180, 820, True),
    "laptop": (1366, 768, False),
    "desktop": (1920, 1080, False),
    "4K screen": (3840, 2160, False),
}

CHECK = r"""() => {
  const out = [], W = document.documentElement.clientWidth;
  const extra = document.documentElement.scrollWidth - W;
  const name = (e) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') || e.textContent || e.id || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
  if (extra > 1) out.push(`scrolls ${extra}px sideways`);
  const scrolls = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false; };
  for (const e of document.querySelectorAll('button, a[href], input, select, textarea, summary, h1, h2')) {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (!r.width || cs.visibility === 'hidden' || r.width <= 1 || cs.opacity === '0' || e.closest('.sr, .sr-only, .skip, .skip-link')) continue;
    if ((r.right > W + 2 || r.left < -2) && !scrolls(e)) out.push(`off the side of the screen: ${name(e)}`);
    if (e.matches('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]), select, textarea') && matchMedia('(pointer: coarse)').matches && parseFloat(cs.fontSize) < 16) out.push(`iPhones zoom in on this box because its text is under 16px: ${name(e)}`);
  }
  // Something fixed or sticky that covers most of a short screen makes the rest unreachable.
  for (const e of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(e);
    if (!/fixed|sticky/.test(cs.position) || cs.pointerEvents === 'none' || e.matches('dialog, canvas')) continue;
    const r = e.getBoundingClientRect();
    if (r.height > innerHeight + 2 && r.width) out.push(`taller than the screen and stuck in place: ${name(e)}`);
  }
  return [...new Set(out)].slice(0, 6);
}"""


COLOURS = "() => [...document.querySelectorAll('body, body *')].map((e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.borderTopColor].join(); })"
PRETEND_OLD = """(() => { const real = CSS.supports.bind(CSS); CSS.supports = (...q) => !/light-dark|:has/.test(q.join()) && real(...q); })()"""


async def limited(work, seconds: int, name: str) -> list[str]:
    """Runs one check with a time limit and a second try. Names the page if it freezes twice."""
    for turn in (1, 2):
        print(f"  start {name}" if VERBOSE else "", end="\n" if VERBOSE else "", flush=True)
        try:
            return await asyncio.wait_for(work(), seconds)
        except asyncio.TimeoutError:
            print(f"  {name} froze for {seconds} seconds (try {turn})", flush=True)
    return [f"{name}: froze twice"]


async def older_browsers(browser, base: str) -> list[str]:
    """Pretends to be a browser without light-dark() and :has(). Every colour should come out the same."""
    async def compare(path, scheme):
        problems, seen = [], []
        for old in (False, True):
            context = await browser.new_context(color_scheme=scheme, reduced_motion="reduce", viewport={"width": 390, "height": 844})
            page = await context.new_page()
            if old:
                await page.add_init_script(PRETEND_OLD)
            await page.goto(base + path, wait_until="load")
            helped = "older-browsers.js" in await page.content()
            if old and helped:
                for _ in range(40):
                    if await page.evaluate("document.documentElement.dataset.olderBrowser === 'ready'"):
                        break
                    await page.wait_for_timeout(150)
                else:
                    problems.append(f"{path} ({scheme}): the older-browser help never finished")
            await page.wait_for_timeout(250)
            seen.append(await page.evaluate(COLOURS))
            await context.close()
        wrong = sum(a != b for a, b in zip(*seen))
        if wrong or len(seen[0]) != len(seen[1]):
            problems.append(f"{path} ({scheme}): {wrong} colours differ in an older browser")
        return problems

    found = []
    for path in PAGES:
        for scheme in ("light", "dark"):
            found += await limited(lambda: compare(path, scheme), 45, f"{path} ({scheme}, older version)")
    return found


async def use_pages(page, base: str) -> list[str]:
    """The things people actually do, by touch, on a phone."""
    problems = []

    async def attempt(name, path, steps):
        try:
            async def work():
                await page.goto(base + path, wait_until="load")
                await steps()
            await asyncio.wait_for(work(), 60)
        except Exception as error:  # noqa: BLE001 - report every kind of failure the same way
            problems.append(f"{name}: {re.sub(chr(10) + '.*', '', str(error))[:140] or type(error).__name__}")

    async def text(selector, expected):
        await page.locator(selector).filter(has_text=expected).first.wait_for(timeout=9000)

    async def chess():
        for square in ("e2", "e4"):
            await page.locator(f'#board [aria-label^="{square},"]').tap()
        await text("#status", "Your move.")

    async def order():
        await page.locator('[aria-label="Add Oxtail"]').tap()
        await page.locator("#tray-button").tap()
        await text("#totals", "$29.38")

    async def logo():  # the F in 87Fix turns into a 6 on the way down, and back again on the way up
        letter = "document.querySelector('.morph .f').getAttribute('d')"
        await page.wait_for_timeout(300)
        start = await page.evaluate(letter)
        await page.evaluate("scrollTo({ top: 900, behavior: 'instant' })")
        await page.locator(".morph.small").wait_for(timeout=9000)
        assert await page.evaluate(letter) != start, "the F didn't become a 6"
        await page.locator(".morph").tap()
        await page.wait_for_function(f"scrollY === 0 && {letter} === '{start}'", timeout=9000)

    async def shop():
        await page.locator(".card").first.tap()
        await page.locator(".buy").tap()
        await text("#cart-title", "Cart")
        await text("#cart-body", "$24.00")

    async def park():
        try:  # the page measures again when its font arrives, so give it a moment to settle
            await page.wait_for_function("document.querySelector('#reverse').getBoundingClientRect().bottom <= innerHeight", timeout=5000)
        except PlaywrightTimeout:
            raise AssertionError("the pedals are below the screen") from None
        await page.locator("#reverse").dispatch_event("pointerdown", {"pointerId": 1})
        await text("#stats", "1 change")

    async def solar():
        await page.get_by_role("button", name="Mars").tap()
        await text("#name", "Mars")

    async def music():
        await page.locator("#play").tap()
        await text("#play", "Pause")

    async def gallery():
        await page.locator("#wall button").first.tap()
        await page.locator("#viewer #next").tap()
        await text("#title", "2 of 12")

    async def post():
        await page.locator(".like").first.tap()
        await text(".like", "129")

    async def forensics():
        await page.locator("#steps button").first.tap()
        await text("#finding", "Evidence")

    async def heal():
        await page.locator("#heal").tap()
        await text("#state", "6 repaired")

    async def tutor():
        await page.locator('[data-q="2 + 3 × 4"]').tap()
        await text("#chat", "2 + 3")

    async def breaks():  # every name must sit on the same line as its own bars, in every area
        await page.locator("#sample").tap()
        await page.locator(".tl .name").first.wait_for(timeout=9000)
        wrong = await page.evaluate("""() => [...document.querySelectorAll('.tl')].filter((t) => !t.querySelector('.hours')
          || [...t.querySelectorAll('.name')].some((n) => { const a = n.getBoundingClientRect(), b = n.nextElementSibling.getBoundingClientRect(); return b.left < a.right || Math.abs((a.top + a.bottom) - (b.top + b.bottom)) > 8; })).length""")
        assert wrong == 0, f"{wrong} areas have names beside the wrong bars"

    for name, path, steps in [("BreakBoard", "03-gym-scheduler/web/", breaks), ("chess", "09-web-projects/chess/", chess), ("restaurant order", "09-web-projects/jamaican-restaurant/", order), ("87Fix logo", "09-web-projects/jamaican-restaurant/", logo), ("shop", "09-web-projects/kite-shop/", shop),
                              ("parking", "09-web-projects/parallel-parking/", park), ("solar system", "09-web-projects/solar-system/", solar), ("music", "09-web-projects/music-player/", music),
                              ("gallery", "09-web-projects/photo-gallery/", gallery), ("photo feed", "09-web-projects/photo-feed/", post), ("forensics", "10-ai-tools/failure-forensics/", forensics),
                              ("self-healing docs", "10-ai-tools/self-healing-docs/", heal), ("Quotie", "06-math-tutor-chatbot/public/", tutor)]:
        await attempt(name, path, steps)
    return problems


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


async def main(engines: list[str]) -> int:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base, failed = f"http://127.0.0.1:{server.server_address[1]}/", 0
    async with async_playwright() as p:
        for engine in engines:
            browser = await getattr(p, engine).launch()
            busy = asyncio.Semaphore(4)

            async def open_page(path, device):
                width, height, touch = DEVICES[device]
                context = await browser.new_context(viewport={"width": width, "height": height}, has_touch=touch, reduced_motion="reduce")
                page, problems = await context.new_page(), []
                page.on("pageerror", lambda e: problems.append(f"script error: {str(e)[:140]}"))
                try:
                    await page.goto(base + path, wait_until="load", timeout=30000)
                    await page.wait_for_timeout(300)
                    problems += await page.evaluate(CHECK)
                except Exception as error:  # noqa: BLE001
                    problems.append(f"didn't load: {str(error)[:120]}")
                await context.close()
                return problems

            async def visit(path, device):
                nonlocal failed
                async with busy:
                    for problem in await limited(lambda: open_page(path, device), 60, f"{path} on {device}"):
                        failed += 1
                        print(f"[{engine}, {device}] {path}: {problem}", flush=True)

            await asyncio.gather(*(visit(path, device) for path in PAGES for device in DEVICES))
            for device in ("small phone", "phone", "phone on its side"):
                width, height, _ = DEVICES[device]
                context = await browser.new_context(viewport={"width": width, "height": height}, has_touch=True)
                page = await context.new_page()
                page.set_default_timeout(9000)
                for problem in await use_pages(page, base):
                    failed += 1
                    print(f"[{engine}, {device}] using {problem}", flush=True)
                await context.close()
            for problem in await older_browsers(browser, base):
                failed += 1
                print(f"[{engine}, older version] {problem}", flush=True)
            await browser.close()
            print(f"{engine}: checked {len(PAGES)} pages on {len(DEVICES)} devices.")
    server.shutdown()
    print(f"{failed} problem(s)." if failed else "Everything works on every device checked.")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main([a for a in sys.argv[1:] if not a.startswith("-")] or ["chromium"])))
