# Andre Blake — Projects for Marketing

Real-world problems I've noticed, and the software I'm building to fix them.
Each folder is a standalone project with its own README, feature plan and starter code.

| # | Project | What it solves | Stack | Status | Website |
|---|---------|----------------|-------|--------|---------|
| 01 | [Sudbury Bus Pass](01-sudbury-bus-pass/) | A faster, cleaner way to buy and show a transit pass: Face ID, Apple Pay / Google Pay, enter your card once | React Native + Expo, Node, Stripe, MongoDB | Starter | [Visit](https://andrecentennial.github.io/Projects-for-Marketing-/01-sudbury-bus-pass/website/) |
| 02 | [Drecoszns Solar](02-drecoszns-solar/) | Solar sizing and savings estimates for homes in Jamaica and Canada | React Native + Expo | Starter + tested calculator | [Visit](https://andrecentennial.github.io/Projects-for-Marketing-/02-drecoszns-solar/website/) |
| 03 | [Gym Staff Scheduler](03-gym-scheduler/) | Weekly staff schedule from a Dayforce export, with breaks staggered so the floor is never left uncovered | Python | Starter + tests | [Visit](https://andrecentennial.github.io/Projects-for-Marketing-/03-gym-scheduler/website/) |
| 04 | [Smart Gym Setup](04-gym-automation/) | One-tap gym setup (varsity game, rentals, Courts A/B/C) that moves dividers, nets and curtains one at a time, safely | Python | Simulator + tests | [Visit](https://andrecentennial.github.io/Projects-for-Marketing-/04-gym-automation/website/) |
| 05 | [Roblox Games](05-roblox-games/) | "Bandit Beater" anime RPG with combat that's actually fun, plus indie game concepts | Luau, Rojo | Starter | [Visit](https://andrecentennial.github.io/Projects-for-Marketing-/05-roblox-games/website/) |
| 06 | [Math Tutor Chatbot](06-math-tutor-chatbot/) | A friendly chat tutor that shows high-schoolers every step of an arithmetic problem | HTML/JS, Node | Working engine + tests | [Visit](https://andrecentennial.github.io/Projects-for-Marketing-/06-math-tutor-chatbot/website/) |
| 07 | [Portfolio Website](07-portfolio-website/) | My personal site that showcases all of the above | HTML/CSS | Ready to deploy | [Visit](https://andrecentennial.github.io/Projects-for-Marketing-/07-portfolio-website/) |

More in this repo:

- [CONTACTS.md](CONTACTS.md): who to reach out to once each project is ready
- [TOOLS-AND-EXTENSIONS.md](TOOLS-AND-EXTENSIONS.md): the apps and VS Code extensions to install for each project
- [ROADMAP.md](ROADMAP.md): build order and milestones

## Websites

Every project has a marketing site in its `website/` folder. They go live once GitHub Pages is on (Settings → Pages → Deploy from branch `main`, folder `/ (root)`). The home page is https://andrecentennial.github.io/Projects-for-Marketing-/ and it opens the portfolio.

## Quick start

```bash
git clone https://github.com/andrecentennial/Projects-for-Marketing-.git
cd Projects-for-Marketing-
```

Then open the README in whichever project folder you want to run.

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

**Live servers:** RideEasy API at https://rideeasy-api.onrender.com and Mathbuddy at https://mathbuddy-uscx.onrender.com. **Putting the servers online:** see [docs/DEPLOY.md](docs/DEPLOY.md). `render.yaml` hosts the RideEasy API and Mathbuddy on Render's free tier from this repo.
