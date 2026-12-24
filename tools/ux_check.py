"""UX principles check: measures the parts of the 20 "principles of UX & animation"
that a tool can measure, on every page (phone and laptop sizes) and in the two phone apps.

    python3 tools/ux_check.py              # report; exits 1 if anything fails
    python3 tools/ux_check.py --json out.json

Measured (fail = clearly broken, warn = worth a look):
   3 Staging the focus     one clear main action in the first screen
   6 Slow in & slow out    no linear easing on finite UI transitions
   9 Snappy timing         UI transitions 100-500 ms
  10 Exaggerated feedback  buttons visibly react to hover or press
  13 Fitts's law           targets near where they're used (main action reachable on phones)
  14 Bigger hit areas      targets at least 24x24 px (WCAG 2.5.8), ideally 44x44 on phones
  15 Hick's law            no more than 7 choices in one menu or group
  16 Miller's law          no more than 9 items in one list or 7 fields in one form step
  17 Doherty threshold     interactions respond in under 400 ms (warn over 200 ms)
  18 Postel's law          forms accept what people actually type
  19 Jakob's law           links look like links, focus is visible, buttons look clickable
  20 Frequency of use      the most-used controls are in reach (phone thumb zone)
   + Reduced motion        nothing keeps moving for people who turn motion off

The rest (squash & stretch, anticipation, pose to pose, follow through, arcs, secondary
action, solid drawing, appeal) are judgment calls; they're listed in the report for review.
"""
from __future__ import annotations

import asyncio
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from a11y_check import PAGES, ROOT, serve  # noqa: E402

PRINCIPLES = {
    1: "Squash & stretch", 2: "Anticipation", 3: "Staging the focus", 4: "Pose to pose",
    5: "Follow through", 6: "Slow in & slow out", 7: "Moving in arcs", 8: "Secondary action",
    9: "Snappy timing", 10: "Exaggerated feedback", 11: "Solid drawing in 3D", 12: "Overall appeal",
    13: "Fitts's law", 14: "Bigger hit areas", 15: "Hick's law", 16: "Miller's law",
    17: "Doherty threshold", 18: "Postel's law", 19: "Jakob's law", 20: "Frequency of use",
    0: "Reduced motion",
}
JUDGMENT = [1, 2, 4, 5, 7, 8, 11, 12]

# Landing pages: one clear main action, and a menu on long pages.
LANDING = {p for p in PAGES if p.endswith("website/") or p == "07-portfolio-website/"}

# Pages that are tools (people come back to use them), with the control used most.
TOOLS = {
    "03-gym-scheduler/web/": "#sample, #file",
    "06-math-tutor-chatbot/public/": "#input",
    "08-creator-toolkit/studio/": "textarea, input, select",
    "08-creator-toolkit/tracker/": "#log-jump",
}

# Runs inside the page. Returns a list of [principle, severity, detail].
PAGE_CHECKS = r"""
({ phone, isTool, mainSel, landing }) => {
  const out = [];
  const add = (p, sev, msg) => out.push([p, sev, msg]);
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('[hidden], [aria-hidden="true"], details:not([open]) > :not(summary)'); };
  const name = (e) => {
    const t = (e.getAttribute('aria-label') || e.textContent || e.value || e.placeholder || e.id || e.tagName).trim().replace(/\s+/g, ' ');
    return `${e.tagName.toLowerCase()} "${t.slice(0, 32)}"`;
  };
  const sel = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [onclick]';
  const targets = [...document.querySelectorAll(sel)].filter(vis);

  // 14 Bigger hit areas. Inline text links are exempt (WCAG 2.5.8), as are inputs inside a label.
  const inline = (e) => e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement &&
    [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const small = [], tiny = [];
  for (const e of targets) {
    if (inline(e)) continue;
    if (e.getBoundingClientRect().width <= 2 && e.labels?.length) continue; // visually hidden; the label is the target
    const box = (e.matches('input[type=checkbox], input[type=radio], input[type=file]') && e.closest('label')) || e;
    const r = box.getBoundingClientRect();
    if (Math.min(r.width, r.height) < 24) tiny.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    else if (phone && Math.min(r.width, r.height) < 44) small.push(`${name(e)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  [...new Set(tiny)].slice(0, 6).forEach((t) => add(14, 'fail', `under 24 px: ${t}`));
  if (small.length) add(14, 'warn', `${small.length} target(s) under 44 px on a phone, e.g. ${[...new Set(small)].slice(0, 3).join('; ')}`);

  // 15 Hick's law: choices in one menu or group.
  const groups = new Set([...document.querySelectorAll('nav, [role=tablist], [role=radiogroup], [role=group], .presets, .seg')]);
  for (const b of document.querySelectorAll('button')) { const p = b.parentElement; if (p && p.querySelectorAll(':scope > button').length >= 3) groups.add(p); }
  for (const g of groups) {
    if (!vis(g)) continue;
    const n = [...g.querySelectorAll('a[href], button, [role=tab], [role=radio], input[type=radio]')].filter(vis).length;
    if (n > 7) add(15, 'warn', `${n} choices in one group (${g.tagName.toLowerCase()}${g.id ? '#' + g.id : g.className ? '.' + String(g.className).split(' ')[0] : ''}); 7 or fewer is easier to choose from`);
  }

  // 16 Miller's law: long lists and long form steps.
  for (const l of document.querySelectorAll('ul, ol')) {
    if (!vis(l) || l.closest('nav, details:not([open])')) continue;
    const n = l.querySelectorAll(':scope > li').length;
    if (n > 9) add(16, 'warn', `a list of ${n} items${l.id ? ' (#' + l.id + ')' : ''}; group it or show fewer at once`);
  }
  const faqs = [...document.querySelectorAll('details')].filter((d) => vis(d) && !d.closest('details details'));
  const faqGroups = new Map();
  for (const d of faqs) faqGroups.set(d.parentElement, (faqGroups.get(d.parentElement) || 0) + 1);
  for (const [p, n] of faqGroups) if (n > 9) add(16, 'warn', `${n} questions in one block${p.id ? ' (#' + p.id + ')' : ''}; split into topics`);
  // Fields are counted per group: a <fieldset> with a heading is one chunk to the eye.
  const fields = (root, skipSets) => [...root.querySelectorAll('input:not([type=hidden]):not([type=submit]), select, textarea')]
    .filter((i) => vis(i) && (!skipSets || !i.closest('fieldset')));
  for (const f of document.querySelectorAll('form')) {
    const loose = fields(f, true).length;
    if (loose > 7) add(16, 'warn', `a form with ${loose} ungrouped fields; group them under headings or split the step`);
    for (const fs of f.querySelectorAll('fieldset')) { const n = fields(fs).length; if (n > 7) add(16, 'warn', `a group of ${n} fields; split it`); }
  }

  // 18 Postel's law: be liberal in what you accept.
  for (const i of document.querySelectorAll('input')) {
    if (!vis(i)) continue;
    const hint = `${i.name} ${i.id} ${i.placeholder} ${i.labels?.[0]?.textContent || ''} ${i.getAttribute('aria-label') || ''}`.toLowerCase();
    if (/e-?mail/.test(hint) && !/number|count|how many|leads|sign-?ups|subscribers/.test(hint) && !['number', 'range'].includes(i.type) && i.type !== 'email' && !/email/.test(i.autocomplete)) add(18, 'warn', `${name(i)} looks like an email field but isn't type=email`);
    if (i.pattern) add(18, 'warn', `${name(i)} has a strict pattern; accept more formats and tidy them up instead`);
    if (i.maxLength > 0 && i.maxLength < 6 && i.type === 'text') add(18, 'warn', `${name(i)} allows only ${i.maxLength} characters`);
    if (/e-?mail|name/.test(hint) && i.autocomplete === 'off') add(18, 'warn', `${name(i)} turns autofill off`);
  }

  // 19 Jakob's law: links look like links; buttons look clickable.
  let plain = 0;
  for (const a of document.querySelectorAll('p a[href], li a[href], dd a[href]')) {
    if (!vis(a) || !inline(a)) continue;
    const cs = getComputedStyle(a);
    if (!cs.textDecorationLine.includes('underline') && cs.borderBottomStyle === 'none') plain++;
  }
  if (plain) add(19, 'warn', `${plain} link(s) inside text aren't underlined, so they don't look like links`);
  const noPointer = [...document.querySelectorAll('button, summary, [role=button]')].filter((b) => vis(b) && !b.disabled && getComputedStyle(b).cursor !== 'pointer');
  if (noPointer.length) add(19, 'warn', `${noPointer.length} button(s) without a pointer cursor, e.g. ${name(noPointer[0])}`);

  // 6 Slow in & slow out, 9 Snappy timing: CSS transitions on everything.
  const secs = (v) => v.split(',').map((x) => (x.trim().endsWith('ms') ? parseFloat(x) : parseFloat(x) * 1000));
  const seen = new Set();
  for (const e of document.querySelectorAll('body *')) {
    const cs = getComputedStyle(e);
    const durs = secs(cs.transitionDuration);
    if (!durs.some((d) => d > 0)) continue;
    const fns = cs.transitionTimingFunction.split(/,(?![^(]*\))/).map((s) => s.trim());
    const props = cs.transitionProperty.split(',').map((s) => s.trim());
    const key = `${e.tagName}.${String(e.className).split(' ')[0]}`;
    durs.forEach((d, k) => {
      const prop = props[k % props.length], fn = fns[k % fns.length];
      if (d === 0 || seen.has(key + prop)) return;
      seen.add(key + prop);
      if (fn === 'linear') add(6, 'warn', `${key} ${prop} eases linearly; ease-out feels more natural`);
      const ambient = e.getBoundingClientRect().width > innerWidth * 0.5 && /opacity|transform|translate|all/.test(prop);
      if (d > (ambient ? 1000 : 600)) add(9, 'warn', `${key} ${prop} takes ${Math.round(d)} ms; UI feedback reads best at 100-500 ms`);
    });
  }
  for (const a of document.getAnimations()) {
    const t = a.effect?.getTiming?.(); if (!t) continue;
    const scrollLinked = a.timeline && !(a.timeline instanceof DocumentTimeline);
    if (!scrollLinked && t.iterations !== Infinity && t.easing === 'linear' && a.animationName && !/spin|stripe|marquee|tick|progress/i.test(a.animationName))
      add(6, 'warn', `animation "${a.animationName}" runs at a linear speed`);
  }

  // 19 / 3 focus: is focus visible? Checked by tabbing in the caller (needs real key presses).
  // 3 Staging the focus: count filled call-to-action buttons in the first screen.
  const fold = innerHeight;
  const filled = (e) => { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); return m && (m.length < 4 || +m[3] > .5) && c !== getComputedStyle(document.body).backgroundColor; };
  const ctas = [...document.querySelectorAll('main a, main button, header a, header button, section a, section button, .hero a, .hero button')]
    .filter((e) => vis(e) && (e.textContent || '').trim().length <= 30 && !e.closest('nav, .sc-float, form, .presets, .quick, .keys, .seg, .sc-banner') && e.getBoundingClientRect().top < fold && e.getBoundingClientRect().width * e.getBoundingClientRect().height > 1800 && filled(e));
  const uniq = [...new Set(ctas)];
  if (landing && uniq.length === 0) add(3, 'warn', 'no filled main-action button in the first screen');
  if (uniq.length > 2) add(3, 'warn', `${uniq.length} filled buttons compete in the first screen: ${uniq.slice(0, 4).map(name).join(', ')}`);

  // 13 Fitts's law / 20 Frequency of use.
  if (isTool) {
    const main = document.querySelector(mainSel);
    if (!main || main.getBoundingClientRect().top > fold) add(20, 'fail', `the most-used control (${mainSel}) is below the first screen`);
  } else if (phone && landing && document.documentElement.scrollHeight > innerHeight * 2.5) {
    const nav = document.querySelector('.sc-float');
    if (!nav) add(13, 'warn', 'no menu on phones');
    else if (nav.getBoundingClientRect().top < innerHeight * 0.6) add(13, 'warn', 'phone menu is out of thumb reach (top of screen)');
  }
  return out;
}
"""

# Hover and press feedback (10), measured with real pointer events.
FEEDBACK = r"""
async (count) => {
  const props = ['backgroundColor', 'color', 'transform', 'boxShadow', 'filter', 'borderColor', 'opacity', 'textDecorationLine', 'outlineStyle', 'scale', 'translate'];
  const snap = (e) => { const cs = getComputedStyle(e); return props.map((p) => cs[p]).join('|'); };
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 30 && r.height > 20 && r.top >= 0 && r.bottom <= innerHeight && !e.disabled; };
  return [...document.querySelectorAll('button, a.btn, .btn, [role=button], .sc-float a, summary')].filter(vis).slice(0, count)
    .map((e, i) => { e.dataset.uxProbe = i; return { i, base: snap(e), label: (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30) }; });
}
"""


async def page_checks(browser, port, path, width, findings):
    phone = width < 700
    page = await browser.new_page(viewport={"width": width, "height": 844 if phone else 800})
    await page.add_init_script("""
      window.__ux = { worst: 0, longTask: 0 };
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.interactionId) __ux.worst = Math.max(__ux.worst, e.duration); })
        .observe({ type: 'event', durationThreshold: 16, buffered: true });
      try { new PerformanceObserver((l) => { for (const e of l.getEntries()) __ux.longTask = Math.max(__ux.longTask, e.duration); })
        .observe({ type: 'longtask', buffered: true }); } catch {}
    """)
    await page.goto(f"http://127.0.0.1:{port}/{path}", wait_until="networkidle")
    await page.wait_for_timeout(400)
    add = lambda p, sev, msg: findings.append({"page": path, "size": "phone" if phone else "laptop", "principle": p, "severity": sev, "detail": msg})

    for p, sev, msg in await page.evaluate(PAGE_CHECKS, {"phone": phone, "isTool": path in TOOLS, "mainSel": TOOLS.get(path, ""), "landing": path in LANDING}):
        add(p, sev, msg)

    # 19 Jakob's law: focus must be visible when tabbing.
    hidden_focus = []
    for _ in range(8):
        await page.keyboard.press("Tab")
        info = await page.evaluate("""() => { const e = document.activeElement; if (!e || e === document.body || !e.matches(':focus')) return null; // focus inside a built-in part (e.g. a date field's calendar button) draws its own ring
          const cs = getComputedStyle(e); const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
          return ring ? null : (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30); }""")
        if info:
            hidden_focus.append(info)
    if hidden_focus:
        add(19, "fail", f"no visible focus ring on: {', '.join(dict.fromkeys(hidden_focus))}")

    # 10 Exaggerated feedback (laptop only: phones have no hover; press is checked in the apps).
    if not phone:
        probes = await page.evaluate(FEEDBACK, 8)
        dead = []
        for pr in probes:
            el = page.locator(f'[data-ux-probe="{pr["i"]}"]')
            try:
                await el.hover(timeout=800)
                await page.wait_for_timeout(260)
                hovered = await el.evaluate("e => { const cs = getComputedStyle(e); return ['backgroundColor','color','transform','boxShadow','filter','borderColor','opacity','textDecorationLine','outlineStyle','scale','translate'].map(p => cs[p]).join('|') }")
            except Exception:
                continue
            if hovered == pr["base"]:
                dead.append(pr["label"] or "button")
            await page.mouse.move(0, 0)
        if dead:
            add(10, "warn", f"no visible hover change on: {', '.join(dict.fromkeys(dead))}")

    # 17 Doherty threshold: click a few safe buttons and read the browser's own interaction timing.
    if not phone:
        safe = await page.evaluate("""() => [...document.querySelectorAll('button, [role=tab], summary')]
          .filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && !b.disabled && !b.closest('form[action]')
            && !/delete|clear|reset|remove|download|export|print|stop|fire|import|share/i.test(b.textContent + (b.getAttribute('aria-label') || '')); })
          .slice(0, 4).map((b, i) => { b.dataset.uxClick = i; return i; })""")
        for i in safe:
            try:
                await page.locator(f'[data-ux-click="{i}"]').click(timeout=1000)
                await page.wait_for_timeout(150)
            except Exception:
                pass
        await page.wait_for_timeout(300)
        ux = await page.evaluate("window.__ux")
        if ux["worst"] > 400:
            add(17, "fail", f"slowest interaction took {round(ux['worst'])} ms (over the 400 ms Doherty threshold)")
        elif ux["worst"] > 200:
            add(17, "warn", f"slowest interaction took {round(ux['worst'])} ms (good is under 200 ms)")
        if ux["longTask"] > 400:
            add(17, "warn", f"the page froze for {round(ux['longTask'])} ms while loading")
    await page.close()


async def reduced_motion(browser, port, path, findings):
    page = await browser.new_page(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
    await page.goto(f"http://127.0.0.1:{port}/{path}", wait_until="networkidle")
    await page.wait_for_timeout(500)
    moving = await page.evaluate("""() => document.getAnimations().filter(a => a.playState === 'running'
      && (!a.timeline || a.timeline instanceof DocumentTimeline) && a.effect.getTiming().iterations === Infinity)
      .map(a => a.animationName || a.constructor.name)""")
    if moving:
        findings.append({"page": path, "size": "laptop", "principle": 0, "severity": "fail",
                         "detail": f"keeps animating with Reduce Motion on: {', '.join(dict.fromkeys(moving))}"})
    await page.close()


# ---------- The two React Native apps (static checks on the source) ----------

APPS = {"01-sudbury-bus-pass": "NorthRoute app", "02-drecoszns-solar": "Drecoszns app"}


def style_blocks(src: str) -> dict[str, str]:
    """name -> body for `name: { ... }` entries in StyleSheet.create."""
    return {m.group(1): m.group(2) for m in re.finditer(r"(\w+):\s*\{([^{}]*)\}", src)}


def big_enough(style: str) -> bool:
    num = lambda key: max([float(x) for x in re.findall(rf"{key}:\s*(\d+(?:\.\d+)?)", style)] or [0])
    style = re.sub(r"space\.(md|lg|xl)", "16", style)  # theme spacing tokens are 16 or more
    return num("minHeight") >= 44 or num("height") >= 44 or num("paddingVertical") >= 12 or num("padding") >= 12


def app_checks(findings):
    for folder, label in APPS.items():
        files = [ROOT / folder / "App.js", *sorted((ROOT / folder / "src").rglob("*.js"))]
        for f in files:
            if not f.exists() or "content" in f.parts:
                continue
            src = f.read_text(encoding="utf-8")
            rel = str(f.relative_to(ROOT))
            styles = style_blocks(src)
            add = lambda p, sev, msg: findings.append({"page": rel, "size": "app", "principle": p, "severity": sev, "detail": msg})

            # 14 Bigger hit areas / 10 Exaggerated feedback for every Pressable.
            for m in re.finditer(r"<(Pressable|TouchableOpacity|SpringPressable)\b((?:=>|[^>])*?)>", src, re.S):
                props = m.group(2)
                line = src[: m.start()].count("\n") + 1
                refs = re.findall(r"(?:styles|s)\.(\w+)", props)
                style = " ".join(styles.get(r, "") for r in refs) + props
                if "hitSlop" not in props and not big_enough(style):
                    add(14, "warn", f"line {line}: {m.group(1)} may be under 44 pt; add minHeight: 44 or hitSlop")
                if m.group(1) == "Pressable" and "pressed" not in props and "android_ripple" not in props:
                    after = src[m.end(): m.end() + 400]
                    if "Haptics" not in props + after:
                        add(10, "warn", f"line {line}: Pressable has no pressed style or haptic, so a tap gives no feedback")
            for m in re.finditer(r"<Text\b[^>]*\bonPress=", src):
                add(14, "warn", f"line {src[: m.start()].count(chr(10)) + 1}: tappable <Text>; use a Pressable with a 44 pt target")

            # 18 Postel's law: text inputs get the right keyboard and autofill.
            for m in re.finditer(r"<TextInput\b(.*?)/>", src, re.S):
                props = m.group(1)
                line = src[: m.start()].count("\n") + 1
                if re.search(r"[Ee]mail", props) and "email-address" not in props:
                    add(18, "warn", f"line {line}: email field without the email keyboard")
                if re.search(r"[Ee]mail", props) and 'autoCapitalize="none"' not in props:
                    add(18, "warn", f"line {line}: email field capitalises the first letter")
                if "keyboardType" not in props and re.search(r"kWh|rate|amount|number|price", props):
                    add(18, "warn", f"line {line}: number field without a number keyboard")

            # 6 / 9 / reduced motion: Animated timings.
            for m in re.finditer(r"Animated\.timing\([^)]*?\{([^}]*)\}", src, re.S):
                cfg = m.group(1)
                line = src[: m.start()].count("\n") + 1
                d = re.search(r"duration:\s*(\d+)", cfg)
                looped = "Animated.loop" in src[max(0, m.start() - 60): m.start()]
                if "Easing.linear" in cfg and not looped:
                    add(6, "warn", f"line {line}: linear easing on a one-off animation")
                if d and int(d.group(1)) > 600 and not looped:
                    add(9, "warn", f"line {line}: {d.group(1)} ms animation; UI feedback reads best at 100-500 ms")
            if re.search(r"Animated\.(timing|spring|loop)|withTiming|withSpring", src) and not re.search(r"ReduceMotion|reduceMotion|isReduceMotionEnabled|useReducedMotion", src):
                add(0, "warn", "animates but never checks the phone's Reduce Motion setting")


async def main(argv):
    from playwright.async_api import async_playwright
    findings: list[dict] = []
    port = serve()
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        for path in PAGES:
            for width in (1280, 390):
                await page_checks(browser, port, path, width, findings)
            await reduced_motion(browser, port, path, findings)
        await browser.close()
    app_checks(findings)

    by_principle = defaultdict(list)
    for f in findings:
        by_principle[f["principle"]].append(f)
    for p in sorted(by_principle, key=lambda k: (k == 0, k)):
        print(f"\n{p:>2}. {PRINCIPLES[p]}" if p else "\n +  Reduced motion")
        for f in by_principle[p]:
            print(f"   [{f['severity']}] {f['page']} ({f['size']}): {f['detail']}")
    fails = sum(f["severity"] == "fail" for f in findings)
    warns = len(findings) - fails
    print(f"\nChecked {len(PAGES)} pages at phone and laptop sizes, plus {len(APPS)} apps.")
    print("Judgment calls to review by eye: " + ", ".join(f"{k} {PRINCIPLES[k]}" for k in JUDGMENT) + ".")
    print(f"{fails} failure(s), {warns} warning(s)." if findings else "Every measurable principle passes.")
    if "--json" in argv:
        Path(argv[argv.index("--json") + 1]).write_text(json.dumps(findings, indent=2), encoding="utf-8")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
