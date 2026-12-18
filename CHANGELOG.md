# Changelog

Notable changes to the projects in this repository. Newest first. Dates are YYYY-MM-DD.

## 2026-12-18 (later)

### Added
- `08-creator-toolkit`: Content Studio, Growth Tracker and Links page. Installable, offline, with backup and restore.
- Auto-posting plan with current platform rules (`08-creator-toolkit/connectors/`).
- `docs/APP-SUSTAINABILITY.md`: what keeps apps useful for 5–10 years, and the toolkit roadmap.

## 2026-12-18

### Added
- "Why this matters" in every app, reading the same `content.json` as its website:
  - RideEasy: new Why screen, linked from the wallet.
  - Drecoszns: "Why solar, why now" section under the calculator.
  - BreakBoard: `python -m scheduler --facts`.
  - CourtCommand: `python -m gymctl facts`.
  - Bandit Breaker: in-game About button (`AboutPanel.client.luau`, text generated into `GameInfo.luau`).
  - Mathbuddy: "Why Mathbuddy?" panel under the tutor.
- Sourced "By the numbers" sections on every website; each fact has a source link and an "as of" date.
- `tools/sync_content.py` keeps app copies in step with each website.
- `tools/check_content.py` blocks broken content and warns when facts or pages get old.
- Automatic checks on every push and once a month (GitHub Actions), and Dependabot updates.
- `SECURITY.md`, `LICENSE`, draft privacy notices and `docs/INDUSTRY-READINESS.md`.

### Changed
- Mathbuddy pitch deck uses the 2025–26 EQAO results.
- Drecoszns FAQ explains Ontario's rebate versus net metering choice.

## Earlier
- Starter apps for all seven projects, marketing websites, editable `content.json`, banners, plans and FAQ.
