# Launch risk checklist — December 23, 2026

Ten common reasons small apps get complaints, fines or lawsuits, and where each project stands. Fines vary a lot by law and country, so no dollar amounts here. Not legal advice.

| # | Risk | Status | Where |
|---|---|---|---|
| 1 | No privacy policy | ✅ Every site and app now has one, linked in its footer (and inside both apps and the Quotie chat). | `*/website/privacy.html`, `07-portfolio-website/privacy.html`, `08-creator-toolkit/privacy.html` |
| 2 | Doesn't say what data is collected | ✅ Each page lists exactly what's collected. Quotie's was out of date (it didn't mention practice tallies) and was rewritten to match the code. | `tools/build_privacy.py` |
| 3 | Doesn't say AI is used | ✅ Quotie names Anthropic and labels every AI answer. Every other page says it doesn't use AI. Creator Toolkit adds a "Made with help from AI" caption label when asked. | Quotie privacy page, `public/app.js` |
| 4 | Outside companies not named | ✅ Named where used: Stripe, MongoDB Atlas, Render, Sentry, Anthropic, GitHub Pages, Google Fonts, Roblox, Apple and Google stores. | privacy pages, Terms §7 |
| 5 | Data kept after it should be deleted | ✅ NorthRoute "Delete account" removes the rider and all passes at once. Quotie practice tallies now delete themselves after 12 months. No app stores uploads on a server. | `server/app.js` `/api/account`, Quotie TTL index |
| 6 | Public storage bucket | ✅ None used. No passwords or keys in the code (scanned). Real staff schedules are never committed. | `SECURITY.md` |
| 7 | Fake testimonials or reviews | ✅ None anywhere (scanned). Keep it that way: only quote real people, with their permission. | — |
| 8 | Hard to cancel | ✅ No subscriptions yet. NorthRoute has in-app account deletion. Terms promise cancel-anytime in the store settings if subscriptions are added. | Terms §4, §13 |
| 9 | Free trial with no reminder | ✅ No free trials. If one is added, remind people before it turns paid (and follow Apple/Google's trial rules). | Terms §4 |
| 10 | No self-harm response | ✅ Quotie (the only chat) now shows helplines immediately, never sends those messages to the AI, and has an always-visible "Talk to someone" link. Before, its AI was told to steer off-topic messages back to math. | `engine/safety.js`, `docs/SAFETY.md` |

## Before launch

- Have the Terms and privacy pages reviewed (for example by a legal clinic).
- Add a real privacy email address to every privacy page.
- Re-check the helpline numbers in `docs/SAFETY.md`.
- Move databases to a Canadian region before schools or the public use them, and update the privacy pages.
