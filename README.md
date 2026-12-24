# Andre Blake — Projects for Marketing

Real-world problems I've noticed, and the software I'm building to fix them.
Each folder is a standalone project with its own README, code, tests and website. Everything is tested automatically on every change.

| # | Project | What it solves | Stack | Status | Try it |
|---|---------|----------------|-------|--------|--------|
| 01 | [NorthRoute Sudbury](01-sudbury-bus-pass/) | Buy and show a transit pass in two taps: Face ID, Apple Pay / Google Pay, card entered once | React Native + Expo, Node, Stripe, MongoDB | v1.0, server live (demo payments) | [Website](https://andrecentennial.github.io/Projects-for-Marketing-/01-sudbury-bus-pass/website/) · [API health](https://rideeasy-api.onrender.com/api/health) |
| 02 | [Drecoszns](02-drecoszns-solar/) | Solar panels, cost, payback, battery backup, roof space and tilt for homes in Jamaica and Canada | React Native + Expo | v1.0, store-ready | [Calculator](https://andrecentennial.github.io/Projects-for-Marketing-/02-drecoszns-solar/website/#calc) |
| 03 | [BreakBoard](03-gym-scheduler/) | Places every staff break from a Dayforce export so no area goes uncovered | Python + JavaScript | v1.0, live | [Web planner](https://andrecentennial.github.io/Projects-for-Marketing-/03-gym-scheduler/web/) |
| 04 | [CourtCommand](04-gym-automation/) | One-tap gym setup that moves dividers, nets and curtains one at a time, safely | Python + JavaScript | v1.0 simulator | [Demo](https://andrecentennial.github.io/Projects-for-Marketing-/04-gym-automation/website/) |
| 05 | [Bandit Breaker](05-roblox-games/) | An anime Roblox RPG with skill-based combat instead of click-spam | Luau, Rojo | v1.0, Island 1 + first boss built | [Website](https://andrecentennial.github.io/Projects-for-Marketing-/05-roblox-games/website/) |
| 06 | [Quotie](06-math-tutor-chatbot/) | Step-by-step math help for high-schoolers: arithmetic, equations, percentages | JavaScript, Node | v1.0, live | [Tutor](https://mathbuddy-uscx.onrender.com) |
| 07 | [Portfolio](07-portfolio-website/) | Andre's site showcasing all of the above | HTML/CSS | Live | [Visit](https://andrecentennial.github.io/Projects-for-Marketing-/07-portfolio-website/) |
| 08 | [Creator Toolkit](08-creator-toolkit/) | Content Studio, Growth Tracker and a links page for promoting the projects | JavaScript (installable web apps) | Live | [Open](https://andrecentennial.github.io/Projects-for-Marketing-/08-creator-toolkit/) |
| 09 | [Web projects](09-web-projects/) | Fifteen small sites and games, from a survey form to a Jamaican restaurant, chess and a music player | HTML, CSS, JavaScript | Live | [Open](https://andrecentennial.github.io/Projects-for-Marketing-/09-web-projects/) |
| 10 | [AI tools](10-ai-tools/) | Running AI in production: semantic cache, cost autopilot, regression detector, failure forensics, self-healing docs | Python, JavaScript | Working tools + tests, demos live | [Open](https://andrecentennial.github.io/Projects-for-Marketing-/10-ai-tools/) |

More in this repo:

- [CONTACTS.md](CONTACTS.md): who to reach out to once each project is ready
- [TOOLS-AND-EXTENSIONS.md](TOOLS-AND-EXTENSIONS.md): the apps and VS Code extensions to install for each project
- [ROADMAP.md](ROADMAP.md): build order and milestones

## Websites

Every project has a marketing site in its `website/` folder. They are live on GitHub Pages, registered with Google Search Console and Bing, and share one interactive design layer (`shared/motion.*`).Projects-for-Marketing-/ and it opens the portfolio.

## Quick start

```bash
git clone https://github.com/andrecentennial/Projects-for-Marketing-.git
cd Projects-for-Marketing-
```

Then open the README in whichever project folder you want to run.

## Where it runs

| | Works on | Checked on every push |
|---|---|---|
| Websites, games and demos | Phones, tablets, computers and TVs with a browser from about 2022 on (Safari 15.4, Chrome 99, Firefox 98 or newer) | Nine screen sizes in Chrome, Safari's engine and Firefox: `python3 tools/device_check.py` |
| Phone apps (01, 02) | iPhone, iPad and Android | Both apps are built for iPhone and Android |
| Python tools (03, 04, 10) | Windows, Mac and Linux with Python 3.11 or newer | Tests run on Linux and Windows. Mac is tested monthly |
| Roblox game (05) | Anything that runs Roblox | Scripts compile |

## About me

Software engineering student at Centennial College. I like building things that make everyday systems (transit, energy, facilities, school) work better for the people who use them.

## Updating a website in one minute

Every `website/` folder has a `content.json`. Edit it on GitHub (pencil icon) and commit; the live site updates in about a minute.

| To change | Edit in content.json |
|---|---|
| The "What's new" banner | `banner.text`, `banner.linkText`, `banner.linkUrl`. Change `banner.id` to show a new banner to people who closed the old one. Delete `banner` to hide it. |
| The "Last updated" date | `lastUpdated` (YYYY-MM-DD) |
| Prices and plans | `plans` (name, price, detail, `highlight: true` for the main plan) |
| FAQ | `faq` (`q` and `a` pairs) |
| Sourced facts ("By the numbers") | `stats` (`value`, `label`, `source`, `url`). Always link the original source. |
| Any other text | Add `data-content="myKey"` to the element in index.html, then add `"myKey": "new text"` to content.json |

The loader is `shared/site-content.js`. After editing, run `python3 tools/sync_content.py` so the apps get the same text (every app also downloads the live file when it can), and `python3 tools/check_content.py` to catch mistakes. Both run automatically on GitHub.

## Creator Toolkit (for promoting the projects)

`08-creator-toolkit/` has three installable apps: **Content Studio** (scripts, captions, posting plan), **Growth Tracker** (what's working) and a **Links page** for your bios. See its README, and `docs/APP-SUSTAINABILITY.md` for how to keep apps thriving for 5–10 years.

**Future-proofing:** `docs/FUTURE-PROOFING.md` covers AI search, social search, AI labels, accessibility rules and store changes, with a yearly calendar. Pages carry their content in the HTML (`tools/bake_content.py`), and every push runs a WCAG 2.2 AA check (`tools/a11y_check.py`).

See `docs/INDUSTRY-READINESS.md` for what each project needs before launch, `SECURITY.md` for security rules and `CHANGELOG.md` for what changed. To preview locally, run `python3 -m http.server` in the repo root and open `http://localhost:8000/<folder>/website/`.

**Live servers:** NorthRoute API at https://rideeasy-api.onrender.com and Quotie at https://mathbuddy-uscx.onrender.com. **Putting the servers online:** see [docs/DEPLOY.md](docs/DEPLOY.md). `render.yaml` hosts the NorthRoute API and Quotie on Render's free tier from this repo.
