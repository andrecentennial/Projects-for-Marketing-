# Intellectual property and name check — December 22, 2026

> Not legal advice. This was a web search of app stores and the public US trademark register (via Justia), **not** a full trademark clearance. Before launch, search the Canadian Trademarks Database (CIPO), the USPTO and Jamaica's JIPO yourself, or ask a trademark agent.

## 1. Product names: what was found

| Name | Risk | What was found | What to do |
|---|---|---|---|
| **Mathbuddy** | **High** | A live App Store app called **Math Buddy: Learn & Practice** from **Math Buddy LLC**, a math-learning company founded in 2007, and a US trademark filing for **MATH BUDDY** (math books and worksheets). Same field (math education), so the confusion risk is high. | **Rename before launch.** |
| **RideEasy** | **Medium–high** | A live App Store app called **RideEasy** (French ride-hailing, rideeasy.fr, Travel category). A registered US mark **EZFARE** (read as "Easy Fare") covers transit ticket and pass apps. | **Rename before an app-store launch**, or get advice first. |
| BreakBoard | Low (so far) | No app or mark with this name found. Nearby names (Breakroom, BreakMode, BreakAlert) are different words. | Keep. Re-check CIPO before launch. |
| CourtCommand | Low (so far) | No match found. Nearby marks (COURTSAPP, COURT CONNECT, COURT DESK, OPENCOURT) are different. | Keep. Re-check before launch. |
| Bandit Breaker | Low (so far) | No match found. | Keep. |
| Drecoszns | Very low | Made-up word, no matches. Made-up names are the strongest kind of trademark. | Keep. Best one to register first. |
| Creator Toolkit | Low risk, but weak | A plain description of what it is. Nobody can stop you using it, but you also can't own it. | Fine as a feature name. Give the product a made-up brand name if it's sold. |

### Rename ideas (made-up words are safest)

Not yet checked. Pick one and it will be searched before anything changes.

- **Mathbuddy →** *Sumora*, *Mathlio*, *Quorvi*
- **RideEasy →** *Faro Pass*, *Tapwell*, *Ridora*

## 2. Other companies' names used in the projects

Using another company's name to say what your product **works with** is normally fine ("nominative" use), as long as you don't use their logo or suggest they endorse you. Current status:

| Name | Where | Status |
|---|---|---|
| GOVA Transit, City of Greater Sudbury | RideEasy | Footer, app and store listing say "Not affiliated". ✅ No GOVA logo or colours used. |
| Dayforce | BreakBoard | Footer says "Not affiliated with Dayforce." ✅ Reads Dayforce CSV exports; no logo. |
| Roblox | Bandit Breaker | Footer names Roblox as a trademark of Roblox Corporation and says the game isn't endorsed. ✅ |
| Apple Pay, Google Pay, Face ID | RideEasy | Words only. Before launch, use Apple's and Google's official buttons and follow their brand guidelines. |
| Stripe, MongoDB, Render, Sentry | Docs, privacy pages | Plain mentions. ✅ |

## 3. Assets in the projects

- **Icons and logos** were drawn for these projects (SVG in `brand/` and each app's assets). No stock or AI images of real brands.
- **Fonts.** The apps use system fonts. The websites load Archivo, Barlow Condensed, Dela Gothic One, Lexend, Outfit, Plus Jakarta Sans and Schibsted Grotesk from Google Fonts, all under the SIL Open Font License, which allows commercial use. No paid fonts. Loading them from Google's servers shows visitors' IP addresses to Google. Self-hosting the font files before an EU launch avoids that.
- **Photos and music**: none bundled. Creator Toolkit users bring their own content (see Terms section 5).
- **Code from others**: open-source packages only. See `THIRD_PARTY_NOTICES.md`. Every package found uses a licence that allows commercial use. Three need a note:
  - **Sentry CLI** (FSL-1.1-MIT): a build tool only. Fine to use. It can't be used to build a product that competes with Sentry, and it becomes MIT after two years.
  - **lightningcss** (MPL-2.0): a build tool only. If you ever change its own files, you must share those changes. Using it as-is needs nothing.
  - **caniuse-lite** (CC BY 4.0): browser data used at build time. Credited in the notices file.

## 4. Protecting your own work

- **Copyright** in your code, text and designs is automatic in Canada and Jamaica from the moment you create it. The repo LICENSE says "All rights reserved", so others may look but not reuse.
- **Trademarks.** Using a name in business gives some protection, but **registering** it is what stops others nationally. Canada: CIPO. Jamaica: JIPO. US: USPTO. Register the names you keep after renaming, starting with the one you'll launch first.
- **Business name.** Register a business name (Ontario Business Registry, or a sole proprietorship in Jamaica) before you take payments, and put that name in the Terms.
- **Domains.** Buy the .com and .ca for each name you keep, before you announce it.
- **Contributors.** If anyone helps write code or designs, have them sign an agreement that assigns the rights to you. See the templates in `legal/README.md`.
