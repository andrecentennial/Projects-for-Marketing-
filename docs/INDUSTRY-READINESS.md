# Industry readiness checklist

What each project needs before real customers use it. Built-in means the repo already does it; To do means a person must act.

## Every project

| Item | Status |
|---|---|
| Automatic tests on every push (GitHub Actions) | Built-in |
| Monthly check that facts and pages aren't out of date | Built-in (`tools/check_content.py`) |
| One file to update site and app (`website/content.json`) | Built-in (`tools/sync_content.py`) |
| Every public fact has a source link and an "as of" date | Built-in |
| Dependency updates (Dependabot) | Built-in. Turn on Dependabot alerts in Settings → Code security |
| Private security reporting | To do: Settings → Code security → Private vulnerability reporting → Enable |
| Branch protection (checks must pass before merging) | To do: Settings → Branches → add a rule for `main` |
| Privacy notice | Drafts in each project's `PRIVACY.md`; get them reviewed |
| Accessibility | Sites use real headings, labels and contrast; test with VoiceOver/TalkBack and keyboard before launch |
| Business registration | To do when the first customer is ready: an Ontario sole proprietorship or corporation, and a business bank account |

## Per project

**RideEasy.** A written agreement with the transit agency and its fare vendor before connecting to real fares. Stripe account in the agency's name, so fare money goes straight to the agency. App Store and Google Play developer accounts.

**Drecoszns.** Written lead terms with each installer (price, refunds for bad leads). Keep rates and rebates current: the monthly check flags facts older than 18 months. Verify each installer's certification before listing.

**BreakBoard.** Confirm break rules for each employer: Ontario's Employment Standards Act sets the minimum, and union contracts can add more. Any Dayforce connection goes through the employer's Dayforce administrator.

**CourtCommand.** Hardware stays in simulation until the facility, the equipment maker and a licensed electrician approve it. Get liability insurance before any real installation. Keep the staff-confirmation step and the movement log; they are the safety case.

**Bandit Breaker.** Roblox content maturity questionnaire, community standards, cosmetics-only purchases. Use a revenue-share agreement in writing with any artist or co-developer.

**Mathbuddy.** School-board privacy review before a pilot, parent consent for student accounts, and a clear rule that arithmetic comes from the tested solver, never from the AI.

## Keeping it current (monthly, 15 minutes)

1. Open the latest **Checks** run on GitHub. Fix anything marked WARNING.
2. Look for newer figures (transit ridership, EQAO results, Roblox quarterly results, electricity rates) and update `content.json`, including `asOf`.
3. Run `python3 tools/sync_content.py`, then commit. Sites update in about a minute, and apps pick up the change next time they open.
4. Add a line to `CHANGELOG.md`.
