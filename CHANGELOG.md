# Changelog

Notable changes to the projects in this repository. Newest first. Dates are YYYY-MM-DD.

## The everyday basics: purchase history, receipts, change password, start over — 2026-12-29

- NorthRoute, Account → Purchase history: every pass bought, newest first, with its date and price. Passes that ran out leave the wallet but stay here. Each has "Share receipt" (pass, date, amount, reference) for an employer or school claim. It handles loading, empty and "try again" states. The server now keeps the price paid on each pass, so a later price change doesn't rewrite history (`GET /api/purchases`).
- NorthRoute: Stripe emails a receipt after every real card payment, in the app and on the web (`receipt_email`).
- NorthRoute, Account → Change password: current password, then the new one twice. It has Show/Hide and plain hints (too short, the two don't match, same as before), says so when the current password is wrong, and keeps this phone signed in. The server already sent a "your password changed" email; this adds the screen.
- NorthRoute, Account: shows your email and the app version (so support knows which version you have). The new screens work with Back, Android back and the browser's Back. All new phrases are in all six languages.
- Drecoszns: "Start over" (asks first) resets every answer and the appliance list, and keeps your name. The version shows at the bottom.
- Tests: 66 NorthRoute server tests (2 new), 48 NorthRoute app tests, 62 Drecoszns tests. Walked through in a browser: empty history, two purchases, receipt file, wrong and mismatched passwords, the new password signing in, and Start over keeping the name.

## NorthRoute and Drecoszns work in a web browser, with a way back everywhere — 2026-12-28

- Both apps now run in any web browser: NorthRoute at `/01-sudbury-bus-pass/app/` and Drecoszns at `/02-drecoszns-solar/app/` on the main site. Vercel builds them into each project's `app/` folder on every deploy (`web-apps.sh`; the folders aren't committed), and each project's website has a button to open its app.
- The browser's Back and Forward buttons follow the app's screens: NorthRoute's sign-up, sign-in, forgot-password and restore steps, and Buy, Account, Language, Buses near me and Why; Drecoszns' Change name. Back inside the app removes those history steps again, so Back never replays a screen you already left.
- Web payments (NorthRoute): card payments open Stripe's own checkout page, at the price set by the server. Stripe's Back link returns to the app with "Payment cancelled. Nothing was charged." After paying, the app says the pass is on its way and checks for it again by itself. The return addresses are fixed on the server. Only the site's own address may call the API from a browser (CORS).
- Pop-up questions now work in browsers. "Activate this pass?", "Sign out?" and "Delete your account?" use the browser's OK / Cancel box; React Native's web version showed nothing at all.
- Web versions of phone-only parts:
  - NorthRoute keeps sign-in and saved passes in the browser's storage.
  - No Face ID prompt; the sign-up text says so.
  - Pass reminders are hidden on the web.
  - "Download my data" and the recovery code save as a file when the browser can't share.
  - A Refresh link replaces pull-to-refresh.
  - Location is allowed for NorthRoute's app only.
- Drecoszns:
  - The name screen opened from "Change name" now has Back and "Keep my name". Before, its only way out, "Skip for now", erased the saved name.
  - The report opens in a new tab with the browser's print box ("Save as PDF").
  - Full-width buttons such as "Get started" no longer shrink to their text, on phones too.
  - The report shows J$ for Jamaica.
- Privacy notices: what a browser keeps. Tests: 64 NorthRoute server tests (3 new: browser access, demo web checkout, Stripe checkout with its Back link), 48 NorthRoute app tests, 62 Drecoszns tests. Both web apps were walked through in a headless browser at phone and laptop sizes, and both phone builds still pass.

## NorthRoute: sign-in now runs on Better Auth — 2026-12-27

- Accounts, passwords and signed-in phones now run on Better Auth, an open-source sign-in library, on NorthRoute's own server and database. Riders are kept in the same `riders` collection. Sign-in methods go in `accounts` and signed-in phones in `sessions`, so Google and Apple sign-in can be added later without rebuilding accounts.
- Nothing changes in the app: the same screens and server addresses, and the same rules on top: one phone signed in at a time, recovery codes, 6-digit reset codes and links, a 15-minute pause after 8 wrong passwords, and an email when a password changes.
- Existing riders keep their password (moved once, automatically, on the first start) and stay signed in on their current phone.
- The secret Better Auth needs is made once and kept in the database unless `BETTER_AUTH_SECRET` is set, so there's nothing to paste into Render.
- Server tests now run on a real MongoDB 8 (CI starts one) instead of an in-memory stand-in. That found a bug that was already there: two identical purchase taps at the same moment could answer one of them with an error (only one pass was ever made). Fixed.
- Privacy notice: new "Staying signed in" paragraph. 61 server tests (5 new for the switch).

## Drecoszns: easier for Jamaica, MWh bills, more devices — 2026-12-27

- In Jamaica you now pick your parish (all 14, with the main towns listed) instead of one of three cities. Each parish uses the sun figure of the nearest measured place, and the more cloudy north-east parishes use the more careful Mandeville figure.
- Usage can be typed in kWh or MWh. Switching converts the number for you (0.35 MWh = 350 kWh), and a line underneath shows the kWh figure the estimate uses.
- Jamaican money shows as J$ (J$1,560,000), and the rate field says J$.
- New "Send on WhatsApp" button under the PDF button: opens WhatsApp with a short summary (system size, cost range, savings, payback, and a note that it's an estimate, not a quote) to send to family or an installer.
- The outage backup list grew from 12 to 28 items and is split into Phones and devices, Fans and cooling, Kitchen, and Around the house. New: tablet, power bank, 4G hotspot (MiFi), desktop computer, radio or Bluetooth speaker, games console, security cameras, mini-split AC, chest freezer, kettle, rice cooker, blender, washing machine, iron, electric shower and CPAP machine.
- The app remembers your parish and unit. 5 new tests (61 in all).

## Drecoszns: dropdown menus — 2026-12-27

- The long rows of option bubbles (where the home is, shade, roof direction, when you use the most power, wind turbine size and where it would stand) are now dropdown fields. Each shows the current choice with a helpful line under it (sun hours for the city, how much less power a north roof makes); tapping opens a sheet from the bottom with every option explained and the current one ticked.
- Works with screen readers (options read as a radio list), Android's back button closes it, a light tap on choosing, and no slide animation when Reduce Motion is on. The Jamaica/Canada switch and on/off add-ons stay as buttons.

## Overall check — 2026-12-27

- Every page now tells search engines which address is the real one (a canonical link to the Vercel copy), so the GitHub Pages backup isn't counted as a duplicate. 42 pages were missing it.
- Privacy and terms pages get their site's tab icon; their generators add both automatically.
- The sitemap lists all 46 public pages (support, privacy, terms, Creator Studio and Tracker were missing).
- A "page not found" page with links back to the main projects, instead of Vercel's plain default.
- The daily uptime check now also confirms NorthRoute can reach its database and the City's bus data, and that the terms page and robots.txt load.
- Full local run: every test suite, app build, accessibility check, page sweep and browser test passes. The UX checker's only warnings are advisory ones in the web-projects and AI-tools pages.

## Floating nav bars follow your scroll — 2026-12-27

- The floating nav bar on every site now slides out as far as you scroll and fades as it goes, then settles fully in or out when you stop, like a phone browser's toolbar. Before, it jumped away as soon as you scrolled. On phones the bar sits at the bottom and slides down. It always shows near the top of the page and while a link in it has keyboard focus.

## Terms of Service updated — 2026-12-27

- Disclaimers added for NorthRoute's live bus times (a guide only; check GOVA for official times), the "Which pass saves you money?" advisor, Drecoszns' JPS bill and quote checkers, and phone reminders.
- New: fair-use limits (sign-in attempts, Quotie's daily AI hints), no bulk scraping, and the right to download your NorthRoute data.
- Third parties now list Vercel, Resend and the City of Greater Sudbury's open data (Open Data Licence).
- Still a draft that needs a legal review before launch.

## Scaling and production basics for NorthRoute and Quotie — 2026-12-26

- **Several copies can run at once.** Anti-guessing limits (sign-in, sign-up, password, admin) and Quotie's daily AI budget are counted in MongoDB, shared by every copy and deleted automatically after each window. If the database is unreachable, limits fall back to memory instead of locking riders out.
- **Background emails with retries.** Reset codes and "password changed" emails are queued in MongoDB and sent by a worker (retries after 5 s, 15 s, 45 s, 2 min, 5 min). Each email is sent exactly once even with several copies, deleted once sent, and never kept past its code's 15 minutes. "Forgot password" now answers at once.
- **Caching.** Quotie remembers AI hints for 24 hours in memory only, so a repeated question is instant and free; its pages are held in memory and gzipped. NorthRoute compresses larger answers.
- **Running in production.** Request IDs on every answer and one log line per request (no personal data or query strings), a readiness check that pings the database (`/api/ready`), and a clean shutdown on redeploy that finishes requests and queued emails first.
- **Riders.** "Download my data" in Account (PIPEDA right of access) and optional reminders before a day or monthly pass ends, scheduled on the phone. Six languages. The passes list is capped at the newest 200.
- **Load test** script and results in docs/LOAD-TEST.md: about 10,000 requests a second for reads on 2 cores; sign-in is the limit by design (strong password hashing), about 13 a second.

## Websites move to Vercel — 2026-12-25

- The websites are live at https://dreco-projects.vercel.app and redeploy on every push to main.
- Every link, search-engine tag, sitemap entry, app "website" and terms link, store-listing privacy URL and the uptime check now use the Vercel address. GitHub Pages stays up as a backup, and its pages point search engines to the Vercel copies.
- Added robots.txt pointing to the sitemap.

## BreakBoard: legal meal times for 10 to 10.5 hour shifts — 2026-12-25

- Shifts over 10 and up to 10.5 hours now get their meal late enough that neither side is over 5 hours. Before, it was placed up to 30 minutes too early and the shift was flagged. Same fix in the web planner and the command line.

## BreakBoard: Centennial Colts colours — 2026-12-25

- The planner and printed sheet use the Colts' green, grey, black and white. Meal breaks are green and rest breaks white on a grey shift. No college logo is used.
- Fixed: in every area but the last of each day, the chart had no hours and names sat beside the wrong person's bars. The device check now tests this.
- Printing now asks the browser to keep the coloured bars, which it usually leaves out.

## BreakBoard: opens Excel and more kinds of exports — 2026-12-25

- The web planner opens Excel (.xlsx) as well as CSV, and reads AM/PM times, most date styles, and shifts written as `9:00 AM - 5:00 PM` in one cell.
- If it doesn't recognize a column, it asks you to match it and remembers that layout. If 05/12 could be May or December, it asks instead of guessing.
- Rows with no times, such as days off, are skipped and counted. Before, one of them rejected the whole file.
- Tested with made-up files only. A real Dayforce export still needs checking.

## BreakBoard: sick calls in any order — 2026-12-25

- Taking someone off on a later day first (Friday, then Monday) left the earlier day's breaks where they were, although the page said they were planned again. Each day now keeps its own "already happened" time.

## Built from what store reviews complain about — 2026-12-24

- **NorthRoute:** the boarding code no longer disappears. It used to live only on the wallet screen, so opening "Buses near me" or closing the app lost a ride already used. Now the phone keeps it and the server returns it with the pass until it runs out. Star the stops you use; they open first, with or without location.
- **Drecoszns:** pick real appliances for power-cut backup (battery size, running and starting watts), and save a one-page PDF report with questions for installers. App and website.
- **Quotie:** quadratic equations with every step, by square roots, factoring or the formula. Accepts both answers in any order and says when one of two is right. New practice topic. Fixed: stacked powers like `((9^1000)^1000)^30` froze the page.
- **BreakBoard:** "Someone called in sick?" plans the rest of the day again without moving breaks already taken and lists who could cover. One person's schedule can be added to a phone calendar.
- **Bandit Breaker:** parry has a server-side cooldown, so spamming it can't block every hit.
- **Honest claims:** the draft of NorthRoute's privacy notice said data is stored in Canada; like the public page, it now says Virginia until launch. The Drecoszns listing no longer advertises installer quote requests, which aren't built. READMEs list what exists today.

## Fixed the failing checks — 2026-12-24

- Parallel park measures the space it really has, so the pedals stay on screen on small iPhones even when the font loads late.
- The Mac test now runs monthly or by hand. GitHub often had no free Mac and reported a failure without testing anything.
- Browser downloads on GitHub that hang are stopped after 4 minutes and tried again.

## NorthRoute: live Sudbury buses near you — 2026-12-24

- New "Buses near me" screen, opened from the wallet. It finds the closest stops and shows when each bus is coming, how many minutes late or early it is running, how far the bus is from the stop, and a "leave now" warning when the walk is longer than the wait. Detours and stops a detour skips show as alerts.
- Data comes from the City of Greater Sudbury's open data (GTFS timetable plus its GTFS Realtime feed of bus positions, predictions and alerts), credited as the City's open data licence requires. When live predictions aren't available, the screen shows timetable times and says so.
- Location is optional and stays on the phone: the server only receives the ID of the chosen stop. Riders who say no can search for a stop by name. Background location is blocked. Privacy notice updated.
- Fixed before release: the feed reader reports missing numbers as 0, which would have shown every bus as "on time". Missing values are now treated as unknown.

## Features that make the money-makers worth paying for — 2026-12-24

- NorthRoute: "Which pass saves you money?" on the buy screen. Set days a week and rides a day; it picks the cheapest of single fares, ride cards, day passes, the 31-day pass or a mix, in all six languages.
- Drecoszns: "Is my installer's quote fair?" on the website (price per watt, panel and inverter sizes, promised output, paperwork), linked from the app.
- Quotie: practice sets (4 topics, 3 levels, scored, with a day streak kept on the device). Progress saves are skipped when the server has no database.
- Gym scheduler: busy-hour staffing per area with a list of coverage gaps, and an Ontario hours check (overtime, written agreements, rest between shifts).

## NorthRoute: fares and source link match the City — 2026-12-24

- The City of Greater Sudbury moved its fares page to `/live/transit/fares-and-passes/`, so the monthly link check marked the old address dead. Updated in the app's content and website.
- Starting example prices now match the City's adult fares on that page (single ride $4.00, day pass $11.50, 6-ride card $20.00, 31-day pass $100.50; they were $3.50, $10, $18 and $88). All four prices were also updated in the live demo database.

## NorthRoute: no errors while the server wakes — 2026-12-24

- On the free plan the server sleeps after 15 quiet minutes, and while it wakes Render's gateway answers **502 Bad Gateway**. Sign-up, sign-in and "Forgot password" were sent once, so the first person after a quiet spell got an error. Now any request the gateway bounces (it never reached NorthRoute, so it's safe) is sent again for up to about 50 seconds, and the launch screen keeps checking until the server is really up. NorthRoute's own errors are never retried, and a purchase keeps its key so it still can't charge twice. 5 new tests (27 total).
- Quotie: the server's package name and the v2.0 release notes said "Mathbuddy"; now "Quotie". The web address stays `mathbuddy-uscx.onrender.com`, since a free Render address can't be renamed (a custom domain like quotie.ca would replace it).

## The Jamaican restaurant is now 87Fix — 2026-12-24

- New name and logo. 876 is Jamaica's area code, and to fix a plate is to serve one. The F is drawn so its curve closes into a 6.
- As you scroll, the logo shrinks into a bar at the top and the F morphs into a 6, so 87Fix becomes 876. Scrolling back up reverses it. People who ask for reduced motion see the still logo.

## Runs on any device — 2026-12-24

- **New check on every push:** `tools/device_check.py` opens every page at nine screen sizes (folded phone to 4K) in Chrome, Safari's engine and Firefox, then plays, orders, shops and parks by touch. The Python and JavaScript projects are also tested on Windows and Mac, and both phone apps are built for iPhone and Android.
- **Older browsers:** `shared/older-browsers.js` gives browsers without `light-dark()` or `:has()` the same colours and highlights.
- **Phones on their side:** proper layouts for parking, chess, music, countdown and the solar system.
- **Tablets and foldables:** NorthRoute keeps the pass in one readable column instead of stretching it.
- Fixed: parking pedals below the screen on small phones, overflow on 280 px screens, garbled text in the command-line tools on Windows, and music staying silent when an iPhone's silent switch is on.

## Web projects and AI tools: modern UI pass — 2026-12-23

- Both folders now use the shared interaction layer (`shared/motion.css` and `motion.js`) that the older sites have.
- Automatic dark mode on the AI tools, the web projects index, survey, login, shop, portfolio and music player.
- Section tabs within thumb reach on phones for the AI tools, the web projects index, the restaurant and the landing page.
- Sliding highlights on filters, numbers that roll to their new value, check marks and confetti when something succeeds, photos that grow into the viewer, fades between pages, and link previews for sharing.
- Fixed: Quotie's chat page no longer scrolls sideways on 320 px phones.

## Portfolio: AI tools and web projects added — 2026-12-23

- The main portfolio now has cards and case studies for `10-ai-tools` and `09-web-projects`.

## AI tools: five Python tools for running AI in production — 2026-12-23

- **New folder `10-ai-tools/`**: semantic cache, LLM cost autopilot (a proxy for the Claude API), model regression detector, failure forensics and self-healing docs. Standard library only.
- Each has tests, a README with its limits, and an interactive demo page fed by the tool's own output.
- The self-healing docs tool checks the READMEs of all five on every push.

## Web projects: fifteen small sites and games — 2026-12-23

- **New folder `09-web-projects/`** in plain HTML, CSS and JavaScript, with an index page: survey form, quiz, photo gallery, countdown, login form, Jamaican restaurant, portfolio, online shop, landing page, solar system, chess, parallel parking, dashboard, photo feed and music player.
- Chess rules are tested against published move counts, and a search proves every parking level can be finished.
- All sixteen pages are in the accessibility and UX checks, and the tests run on every push.

## Drecoszns: check your JPS bill — 2026-12-23

- **Upload a JPS bill (PDF) on the Drecoszns website** and it re-does every line of the maths: both energy blocks, customer charge, foreign-exchange adjustment, fuel and IPP charges, GCT, the government rebate and subsidy, and the amount to pay. Any line that doesn't add up is highlighted, with what it should be.
- Shows the real cost per kWh (everything included) and what one more kWh adds, flags estimated readings, meter readings that don't match, and charges it doesn't recognise (still counted in the totals).
- **Solar what-if slider:** what this same bill would have been if panels covered part of the month's power. "Plan solar from this bill" fills the solar calculator with the bill's usage and real rate.
- **Private by design:** the PDF is read by the visitor's own browser (PDF.js, self-hosted, loaded only when a file is picked) and never uploaded. Name, account number, meter number and address are never read. Text from the PDF is only ever shown as text.
- Built and tested against a real December 2026 RT10 bill (personal details replaced in the test copy): 12 unit tests, plus a browser test of good, overcharged, scanned, non-JPS and broken files in light and dark mode at 320–1280 px.

## Learned from other repos — 2026-12-23

- **Tap-through tests (Maestro)** for NorthRoute: sign-up, wrong password, forgot password and the language switch, using stable `testID`s that don't change with wording or language. How to run them: `docs/E2E-TESTING.md`.
- **`docs/USEFUL-REPOS.md`**: the repos and data sources that help each project, what was already applied (OWASP, Maestro, axe-core) and what's next (Greater Sudbury's live GTFS feeds for "next bus", NREL PVWatts to cross-check solar estimates, Weblate for community translations).

## NorthRoute sign-in checked against OWASP — 2026-12-23

Checked against the OWASP Forgot Password and Password Storage cheat sheets, and fixed what fell short:
- **No automatic sign-in after a reset**: the rider signs in with the new password the usual way, and every phone is signed out.
- **"Your password was changed" email** after any change (never containing the password).
- **One reset email per account per minute**, on top of the per-network limit; the answer never reveals whether an account exists.
- **New password typed twice** on the reset screens.
- **Stronger hashing**: scrypt N=2^14, r=8, p=5 (an OWASP-listed setting; was p=1). Older hashes upgrade the next time the rider signs in.
- 34 server tests.

## NorthRoute: choose your language — 2026-12-23

- **Language picker on first open**, before sign-up: English, Français, 中文（简体）, ਪੰਜਾਬੀ, Español and Tagalog, each written in its own language. The phone's language is pre-selected, the screen switches the moment one is tapped, and the choice is remembered. Change it any time in Account → Language.
- 176 phrases translated per language (Chinese, Punjabi, Spanish and Tagalog are machine-assisted: checked for meaning and placeholders, but a native speaker should review each before launch). Anything untranslated falls back to English, never blank.
- New tests fail the build if any phrase on screen is missing from any language or a `{placeholder}` is lost.
- Not yet: Arabic and other right-to-left languages (the layout must flip, which needs an app restart), and Anishinaabemowin (Ojibwe), which should be translated with a local Indigenous partner rather than by software.

## NorthRoute: real sign-in — 2026-12-23

- **Email + password accounts.** Sign-up now asks for a password (8+ characters, common ones refused). Passwords are stored only as salted scrypt hashes. The phone's password manager can suggest and save it.
- **Sign in** on any phone with email + password; the old phone is signed out. Eight wrong passwords in a row pause the account for 15 minutes, and a wrong password and an unknown email get the same answer.
- **Forgot password:** a 6-digit code by email (through Resend, once `RESEND_API_KEY` is set on Render), valid 15 minutes, 5 tries. It doesn't reveal whether an email has an account. Until email is switched on, the app sends riders to their recovery code instead, which also sets a new password.
- **Accounts made before passwords** are told so at sign-in and sent to Forgot password to set one.
- "Email already registered" now offers Sign in instead of a dead end.
- **Reset link by email:** the reset email also carries a link to a "Choose a new password" page (served by the NorthRoute server, works in any browser, even before the app is in the stores). The link's secret sits after `#`, so it never reaches server logs; it works once, for 15 minutes, and is wiped from the address bar on open.
- The recovery-code screen now has "Lost your recovery code? Reset by email".
- 12 new server tests (31 total). Privacy notice names Resend and explains password storage.

## Phone fixes — 2026-12-23

- **Loading screen fills the whole phone:** it now takes its size from the phone's screen instead of the layout around it, and the animation scales up on big phones (NorthRoute and Drecoszns).
- **NorthRoute "Email already registered" dead end:** signing up with an email that already has an account now offers "Sign in with my code" (the recovery code) or "Use another email", instead of a plain error. The link under sign-up now reads "Already have an account? Sign in".

## Design polish pass (the ones that applied) — 2026-12-23

- **Preview images:** the portfolio, Creator Toolkit, Link hub and the bare site address now show a 1200×630 preview card when shared (they were blank). Every privacy page now has a search description.
- **Buttons on one line:** button labels on all five landing pages no longer wrap on narrow phones.
- **No tiny text:** the BreakBoard timeline and Growth Tracker chart labels went from 11px to 12.5px.
- Already passing, so unchanged: focus rings kept everywhere, nothing scrolls sideways (checked at 3 screen sizes), no 100vh full screens, 30 fps animations, one design system per app, urgency in words as well as colour. Slashed zeros aren't needed: recovery codes already leave out 0/O and 1/I/L.

## Checked against 10 common lawsuit risks — 2026-12-23

- **Self-harm response (Quotie):** messages about suicide, self-harm or being hurt now get helplines right away (9-8-8 and Kids Help Phone in Canada, 888-NEW-LIFE in Jamaica, 9-1-1 / 119), with tap-to-call and tap-to-text. They're never solved, never sent to the AI and never recorded; the server checks again; the AI's instructions no longer steer a student in distress back to math; a "Talk to someone now" link is always under the chat. 16 phrasing tests (risky caught, ordinary math not). Numbers checked on official sites; see `docs/SAFETY.md`.
- **Privacy pages** for the six projects that had none (Quotie, BreakBoard, CourtCommand, Bandit Breaker, Creator Toolkit, portfolio), generated by `tools/build_privacy.py`, linked in every footer, the Quotie chat, the BreakBoard planner and all three toolkit apps (plus right under the Link hub's email sign-up). CI checks they stay in sync.
- Quotie's notice was out of date and now matches the code (practice tallies, Anthropic named, AI labelled); tallies now delete themselves after 12 months (MongoDB TTL index).
- NorthRoute and Drecoszns pages now name Render, GitHub Pages and Google Fonts and say whether AI is used.
- No fake testimonials, no public storage, no committed secrets, account deletion removes everything: checked. Summary in `legal/LAUNCH-RISK-CHECKLIST.md`.

## Lottie loading screens that wait for real data — 2026-12-22

- **Lottie animations** for both apps, drawn from scratch by `tools/make_lottie.py` (original artwork, no licence to track): NorthRoute's bus rolls along with turning wheels and tap-to-ride waves; Drecoszns' sun glows with turning rays over three bobbing, shining panels. Seamless 3 s loops, 8–12 KB each, checked by rendering frames with lottie-web. Player: `lottie-react-native` 7.5.0 (the version Expo SDK 58 pins; works in Expo Go).
- **Async loading:** the screen stays until the app's data is ready, then fades. NorthRoute wakes the server, reads the sign-in and, if signed in, downloads the passes, all at once (`services/startup.js`); the wallet then opens already filled in. Drecoszns waits for the saved settings and name. At least 1.2 s so it never flickers; at most 12 s so a sleeping server can't trap anyone. Reduce Motion shows a still frame and a spinner.
- 6 new startup tests (signed out, signed in, unsaved recovery code, server that never answers, failed download, time limits). The earlier hand-built Drecoszns intro is replaced.

## Drecoszns: sticky jump bar and "See my results" button — 2026-12-22

- A row of section buttons (Home · Usage · Add-ons · Results · Backup) stays at the top: tap to glide there; the section on screen lights up. Chosen over a side menu, which on a phone squeezes the content and sits under the scrolling thumb.
- A floating "See my results" button appears while the results card is off screen.

## Drecoszns: animated load-in, welcome screen and "Hi {name}" — 2026-12-22

- **Load-in:** the sun rises over a green hill, its rays turn, three solar panels slide up and the name fades in (about 1.6 s). Starts on the splash screen's colour so there's no flash; tap to skip; Reduce Motion shows a still version.
- **Welcome screen** on first open: "What should we call you?" with Get started or Skip for now. The name is saved only on the phone (no password, no server): Drecoszns has no accounts, and Apple rejects apps that force a login they don't need (rule 5.1.1).
- The calculator now says "Hi Andre" with a Change name link. Privacy notice updated. 3 new tests (name cleaning, first name, damaged saved data).

## NorthRoute: "Hi {first name}" at the top — 2026-12-22

- The pass screen now opens with "Hi Andre" (first name of whoever is signed in; "Bonjour" in French), with the fare type underneath. Falls back to "Hi there" for an empty name and shortens very long ones. 3 new tests.

## NorthRoute: back button at the top of every screen — 2026-12-22

- New `BackBar` (‹ My pass) at the top left of Buy a pass, Why NorthRoute, Account and Restore. iPhones have no back key, so the only way back was a button at the bottom. 44 pt target, screen-reader label, French text. Android's back key still works too.

## Fix: NorthRoute showed 404 after Continue when run with `npx expo start` — 2026-12-22

- The server address only came from `eas.json`, which store builds read but `npx expo start` doesn't, so requests went to `undefined/api/...` and the Expo dev server answered 404. The app now falls back to the live server (a `.env` can still point at a local one).
- The app pings the server when it opens, so the free server (asleep after 15 minutes idle) is usually awake by the time someone taps Continue.

## Math app renamed to Quotie — 2026-12-22

- Quorvi → Quotie (from *quotient*) everywhere users see it, including the link-preview image. Checked first: no app or trademark with that name.

## Bus app renamed to NorthRoute — 2026-12-22

- Tapwell → NorthRoute everywhere users see it, plus app-store IDs (`com.andreblake.northroute`, scheme `northroute://`). Checked first: no app or trademark with that name. SnapSolve was considered for the math app but is taken (several apps and a US trademark filing), so the math app stays Quorvi for now.

## Renamed RideEasy to Tapwell and Mathbuddy to Quorvi — 2026-12-22

- Both old names clashed with existing apps (a RideEasy ride-hailing app; Math Buddy LLC's math app and a MATH BUDDY trademark filing). The new names had no conflicts in app stores or the US trademark register.
- Renamed everywhere users see it: apps, websites, store listings, French strings, terms, privacy and support pages, the admin panel, social preview images and docs. App-store IDs are now `com.andreblake.tapwell`, `merchant.com.andreblake.tapwell`, scheme `tapwell://`.
- Kept internal names so nothing breaks: Render server addresses, database names, on-phone storage keys, Sentry project, folder names. Older changelog entries keep the old names.

## Legal pack: terms, IP and name check — 2026-12-22

- `legal/TERMS.md` and the published `legal/terms.html`: Terms of Service for every app (the 18 usual sections, Ontario law, no forced arbitration for consumers, App Store terms, a note for each product). Linked from every site footer, both privacy pages, RideEasy's Account screen (with French) and Drecoszns' footer.
- `legal/IP-AND-NAMES.md`: name clash check. Mathbuddy (high risk) and RideEasy (medium–high) clash with existing apps; the other names found no conflicts. Also covers other brands' names, fonts and assets, and how to register your own.
- `legal/THIRD_PARTY_NOTICES.md` + `tools/third_party_notices.py`: licence audit of every installed package. All allow commercial use.
- `legal/README.md`: open-licence template repos for user policies (GitHub site-policy, Basecamp, Legalmattic, Creative Commons) and for your own deals (Common Paper NDA, contractor, pilot, SaaS agreements).
- CI checks that terms.html matches TERMS.md; the accessibility check covers the terms page.

## Break-proofing — 2026-12-22

Tested against common and rare failures: bad connection, big text, lost saves, dark mode, double charges, the back button, long names, rotation and scripts in names, plus clock tampering, corrupt saved data, other-phone sign-ins, huge inputs and full storage.

- **RideEasy:** requests give up after 15 s and reads retry once; every purchase carries a key, so a double tap or a retry after a dropped connection is one purchase (one pass, one Stripe payment via idempotency keys); the recovery code is kept until you confirm you saved it and Account can issue a new one; Back on that screen asks first; signing in on another phone signs this one out cleanly instead of showing stale passes; offline passes are refused if the phone's clock was moved back or the saved list is over 3 days old; names are cleaned on the server (no control characters, invisible direction marks or < >, max 80); long names and very large text can't break the wallet, ticket or Buy screen; corrupt saved data can't crash launch.
- **Drecoszns:** remembers what you entered (app and website); reads "1,200", "$0.16", "0,16"; absurd numbers get a clear message; rotates on iPad.
- **Mathbuddy:** problems over 300 characters or 30 brackets deep are refused politely (they crashed the solver); unexpected errors show a friendly message; AI hints time out after 20 s on the page and 25 s on the server; odd request bodies can't cause a server error.
- **BreakBoard:** about 3× faster on big files; files over 2,500 shifts get a clear message instead of freezing the page.
- **CSV exports** (BreakBoard, Growth tracker): cells that start like a spreadsheet formula are made harmless (CSV injection).
- **Growth tracker:** half-typed posts are kept as a draft; a double click saves once and never saves a blank post; damaged saved data can't stop the page drawing; a warning if the device won't save.
- New tests for each case; every page checked at phone, laptop and phone-landscape sizes.

## Drecoszns: night use, battery for nights, small wind — 2026-12-22

- Asks when the home uses most power (daytime, even, evenings and nights). Panels make nothing at night; where exports earn less than the bill rate (Jamaica, about a third), night use now lowers savings honestly. Under full-rate net metering (most of Canada) it barely matters, and the calculator says so.
- Optional **battery for nights**, sized from night use and costed (about C$1,200 or J$195,000 per kWh installed).
- Optional **small wind turbine** (1.5, 3 or 5 kW) for calm nights and cloudy days. Output uses the Ontario government's estimate formula (1.64 × D² × V³) from the site's wind speed, capped at a 35% capacity factor; cost about C$9,500 or J$1.12 million per kW installed (Ontario guide: C$8,000–11,000). Wind replaces some panels rather than being added on top. Warns under 4 m/s.
- Each add-on shows its own extra cost, extra yearly savings and payback, with a plain verdict when it won't pay for itself in its working life. Shown in the app and on the website; FAQ updated.

## UX principles check — 2026-12-22

- New `tools/ux_check.py` measures the 20 principles of UX & animation that a tool can measure (hit areas, Fitts, Hick, Miller, Doherty, Postel, Jakob, frequency of use, staging, easing, timing, feedback, reduced motion) on every page at phone and laptop sizes and in both apps. It runs in CI. Per-project verdicts: `docs/ux-principles.md`.
- Fixed what it found: small banner, "Back" and toggle targets; missing hover and press states; Mathbuddy examples cut to 6; the Growth tracker form grouped, with a "+ Log a post" button at the top; hero buttons on BreakBoard and CourtCommand; RideEasy fare chips are now real buttons; a new `Tap` component gives every plain button in both apps a 44 pt target and press feedback.
- Bandit Breaker hits now flash white, show a damage number that pops, settles and curves away, and a combo finisher shoves the bandit back (calmer with Roblox's Reduce Motion setting).

## Floating navigation — 2026-12-22

- Every project site and the portfolio now has a floating, frosted-glass menu in its own colours: a pill at the top centre on laptops, and a bottom tab bar within thumb reach on phones. It tucks away while you scroll down to read, comes back when you scroll up (never while it has keyboard focus), and highlights the section you're reading.
- It's mostly solid rather than fully see-through, so text stays readable on any background; it passes the WCAG 2.2 AA contrast check in light and dark mode.
- Replaces the static menus on RideEasy and the portfolio. Built once in `shared/motion.js` and `shared/motion.css`; each page lists its sections in `<body data-nav="...">`.
- RideEasy's site no longer says reduced-fare proof is uploaded in the app (there is no upload step).

## v2.0 — 2026-12-22

Every project was rebuilt around what reviews say rival apps and sites get wrong. Earlier V2 entries below cover RideEasy, Drecoszns, BreakBoard and the App Store check; this entry covers the rest.

- **CourtCommand:** optional hold-to-run mode (equipment moves only while the button is held); a fire-alarm response that stops everything and raises the dividers to clear exit routes, with presets locked until the alarm is reset; trained-operator PINs (hashed, three wrong tries lock for five minutes) and a run log of who ran what. All three are in the Python controller and the website simulator.
- **Bandit Breaker:** rested XP, so players returning after a break earn double XP until they've caught up; the no-pay-to-win rule is now code: every shop item must be cosmetic and earnable by playing, the server won't start otherwise, and CI runs Luau tests for it.
- **Mathbuddy:** "Try it first" is on by default: students answer before seeing any working, get a hint ladder when they're wrong, and see the full solution after a real attempt. Answers like `x = 4`, `8/2` and `.5` are marked correctly, and rounded decimals count as "close".
- **Portfolio:** each project card has a case study (problem, what I built, proof), and the contact section says what I'm looking for, with a button to start a conversation.
- **Creator Toolkit link page:** one pinned "Featured" link, a cap on the list with the rest under "More", and links that can be scheduled to appear and disappear on set dates.
- **All sites:** fixed a decorative glow that made six pages scroll sideways a little on phones and laptops.

## RideEasy in French — 2026-12-22

- The app follows the phone's language: English or Canadian French. Riders can also choose French for RideEasy alone in the phone's settings.
- Every screen, alert, pass name, fare name, server error, date, time and price (3,50 $) is translated or formatted for French. The Face ID permission prompt is translated too.
- A test fails if any on-screen phrase has no French translation, so new text can't ship in English only.
- Still English: the "Why RideEasy" plans and FAQ content, and the website. The French should be checked by a fluent speaker before launch.

## Phone compatibility fixes — 2026-12-22

- **Android back button** in RideEasy goes back to the wallet from Buy, Why and Account instead of closing the app.
- **Keyboard and large text:** RideEasy's sign-up and restore screens scroll and lift above the keyboard; Drecoszns' inputs stay visible while typing.
- **Dark mode:** each app now tells the phone which scheme it's designed in (RideEasy dark, Drecoszns light), so the keyboard, alerts and status bar match instead of clashing.
- **Concession fare** is now accepted by the server (it was being saved as Adult), and the sign-up screen no longer promises a proof upload that didn't exist.

## V2, part 1: RideEasy, Drecoszns, BreakBoard, App Store check — 2026-12-22

- **RideEasy:** a recovery code at sign-up moves your passes to a new phone (the old one is signed out); passes open with no signal and time passes show a moving ticket offline; the screen goes to full brightness while a pass is showing.
- **RideEasy:** new Account screen with sign out and **delete account** (App Store guideline 5.1.1(v)); the server removes the rider, their passes and saved cards, and logs the deletion with no personal details.
- **Drecoszns:** shade and roof direction change the estimate; savings, cost and payback are shown as a range; every assumption is listed under "How we worked this out". The app layout stays a readable width on iPad.
- **BreakBoard:** checks Ontario's 5-hour eating-period rule (ESA s. 20) and flags long shifts that need a second meal break; meal breaks are now timed so the stretch after them is 5 hours or less too; "re-plan from now" keeps breaks already taken.
- **Help pages** for RideEasy and Drecoszns, linked from both apps and websites, plus **App Store reviewer notes** with a checklist of the 12 most common rejection reasons.

## Bandit Breaker fix and Luau check — 2026-12-22

- Fixed a syntax error in `Enemies.luau` (a line starting with `(` read as a call on the previous line), which would have stopped enemies loading in Roblox.
- CI now compiles every Bandit Breaker script with the official Luau compiler on each push.

## Scroll scenes (native CSS) — 2026-12-22

- One scroll-linked scene each on Drecoszns (the sun climbs and the panel charges), CourtCommand (safety cards lower one at a time, like curtains) and RideEasy (each "How it works" stop lights up).
- Built with the browser's own scroll-driven animations (Baseline in every major browser since Firefox 159), not GSAP, Lenis or React Bits: no library, no licence terms, runs off the main thread.
- Inside `@supports (animation-timeline: view())` and `prefers-reduced-motion: no-preference`, so other browsers and Reduce Motion users see the page unchanged. Checked on desktop and phone widths that every element ends fully visible.

## Crash and error reports (Sentry) — 2026-12-22

- Sentry projects for RideEasy (app and server), Drecoszns (app) and Mathbuddy (server), on the free plan.
- Errors only: no performance tracing, screen recordings or session replays.
- Privacy: reports carry no sign-in tokens, headers, cookies, request bodies, user details or anything after "?" in an address. A test proves a failing request with a token and an email reaches Sentry without either (`tests/sentry-privacy.test.js`), and fails if the stripping is removed.
- Off unless `SENTRY_DSN` is set (servers) or in release builds only (apps), so tests and development send nothing. Mathbuddy still runs with no packages installed.
- App builds skip uploading source maps (`SENTRY_DISABLE_AUTO_UPLOAD` in eas.json) until a Sentry auth token is added as an EAS secret; without that switch, iOS and Android release builds would fail.
- Privacy notices updated to describe crash reports.
- Health checks show the deployed commit; Render redeploys automatically on push.

## Security review — 2026-12-22

- RideEasy: the Stripe webhook now refuses all events when its signing secret is missing, and the server won't start with a Stripe key but no webhook secret. Before, a missing secret would have let a faked "payment succeeded" event add passes without paying. Tests cover forged, wrong-secret and repeated events.
- RideEasy: rate limiter keeps one counter per address (changing the URL can't create endless counters) and clears old ones, so memory can't be filled; a generous flood guard on all API routes; overlong sign-in tokens rejected; webhook errors no longer echo details.
- Both servers send security headers (no framing of the admin panel, no MIME sniffing, HTTPS only, a strict content policy).
- Mathbuddy: AI answers limited to 6 a minute per visitor and 300 a day in total (`AI_DAILY_LIMIT`), so nobody can run up the AI bill; practice saves rate-limited; bad addresses get 400 instead of 500.
- Mathbuddy: the server now serves its own copy of the motion files (it couldn't reach ../shared on Render); CI checks the copy matches.
- Uptime workflow runs with read-only repository access.
- Checked and fine: no secrets in the repo or its history; passwords stored only as hashes; prices set by the server; riders can't see each other's passes; file paths can't escape the public folder; every page escapes what users type.
- Not fixed: npm advisories in Expo's build tools (plist, xcode, minimatch). They run only on the developer's computer during builds, not in the apps, and the only offered fix is going back to Expo 52. Dependabot will pick up Expo's patch.

## App icons for every phone — 2026-12-22

- New icon set for all eight projects, each in its own colours (`brand/icons/`, drawn by `tools/make_icons.py`; re-run it to change a colour).
- iPhone/iPad: solid square icon (the App Store rejects transparent icons), plus dark and tinted versions for iOS 18+ Home Screens.
- Android: separate background and foreground layers so every phone maker can cut its own shape (circle, rounded square, teardrop), plus a one-colour layer for Android 13+ themed icons.
- Websites: favicon, iPhone home-screen icon and an install manifest (Android "Add to Home screen") on every site.
- Checked with Expo prebuild for both platforms; same app code and features on both.

## 2026-12-22: app-quality motion (ideas from 60fps.design)

- Spring physics on card lifts, buttons and toggles: they overshoot slightly and settle, like iOS.
- Numbers tick to their new value: Drecoszns results when you change city or usage, and every site's stat cards count up when they scroll into view.
- Drecoszns country switch is a segmented control with a sliding pill.
- Success states: a checkmark draws itself and confetti falls when CourtCommand finishes a setup, when BreakBoard covers every area, and when a student finishes all steps in Mathbuddy's practice mode.
- Staggered card entrances, and a gentle idle pulse on each hero's main button.
- Drecoszns app: spring presses with light haptic taps, results that count up, and a results card that springs into view (new `src/components/Motion.js`, adds `expo-haptics`).
- Everything respects reduced-motion settings on the web and the phone's Reduce Motion setting.

## 2026-12-22: interactive design layer

- New shared `shared/motion.css` and `shared/motion.js` on all seven sites: floating glyphs in each hero that drift away from the pointer, a hero glow that follows the pointer, cards that lift and tilt with floating icons on hover, buttons with a shine and a slight pull toward the pointer, and sections that ease in on scroll.
- Each site has its own colours and signature: RideEasy a moving route line, Drecoszns a pulsing sun, BreakBoard clock glyphs, CourtCommand a curtain sweep across cards, Bandit Breaker a gold slash across cards, Mathbuddy floating math symbols, the portfolio the project icons.
- All motion turns off for people who ask their device for reduced motion, and on touch screens. Accessibility check still passes (WCAG 2.2 AA).

## 2026-12-22: Drecoszns sizing and input checks

- The calculator now also gives roof space, panel tilt (about the site's latitude, facing south), inverter size, average daily power, and battery backup for chosen essential loads and outage length. Rules adapted from an installer's selection chart and corrected for Jamaica and Canada (that chart assumed India's 4 sun hours and 28° tilt).
- Plain-language input checks: empty or non-numeric usage, daily use typed as monthly, yearly use typed as monthly, rates typed in cents, and rates far from typical. Same checks in the app and on the website. 13 tests.

## 2026-12-21: deploy-ready

- RideEasy API and Mathbuddy have Dockerfiles, `/api/health` checks and a Render blueprint (`render.yaml`). GitHub now builds both images on every push. Guide: `docs/DEPLOY.md`.
- Privacy notices now say where data is actually stored during testing (AWS, Virginia) and promise a move to Montréal before launch.
- Portfolio: seven projects with v1.0 status and "Try it" links. Cards are written into the page, so search engines and AI crawlers see them without running JavaScript.
- Links page shows project cards right away instead of waiting on the network. Fixed the doubled "New: New:" text.
- CourtCommand's share image uses its safety statistic.

## 2026-12-21: future-proofing

### Added
- **Content in the page:** `tools/bake_content.py` writes each site's facts, plans and FAQ into its HTML, so AI search crawlers and link previews that don't run JavaScript still see them. It also writes search descriptions, canonical links, Open Graph and Twitter cards, schema.org data and a 1200×630 share image (`og.png`) per site. `sitemap.xml` added.
- **Accessibility:** `tools/a11y_check.py` runs axe-core (WCAG 2.2 A and AA) on 15 pages in light and dark mode at two sizes on every push. 38 problems fixed (contrast and keyboard access); now zero.
- **Monthly link check:** `tools/check_links.py`.
- **Content Studio:** search phrases for social search (on screen, first in captions, in YouTube titles); AI-use switch with caption disclosure and per-platform label steps; updated video lengths (Shorts up to 3 min; Reels under 3 min to reach new viewers).
- **Mathbuddy:** AI-written hints are labelled, with a notice explaining which answers come from the solver and which from AI.
- Docs: `docs/FUTURE-PROOFING.md` (sourced, with a yearly calendar), `docs/ACCESSIBILITY.md`, Apple's new age-rating questions in `docs/STORE-SUBMISSION.md`.

### Changed
- Darker accent colours where text didn't reach 4.5:1 contrast: Drecoszns green, Bandit Breaker red, the Studio and Growth buttons, and the portfolio status labels.

## 2026-12-19: version 1.0

### Added
- **RideEasy server 1.0:** fares and service notices live in MongoDB; agency admin panel (`/admin`) to edit fares and post or end notices, with a change log; demo mode that works with no Stripe keys; Stripe test-key-only guard; input validation, rate limiting, safe pass ids; index self-repair on start-up; 7 tests.
- **RideEasy app:** fares and notices come from the server; demo purchases; clearer activation errors.
- **MongoDB:** `rideeasy` (riders, passes, products, notices, auditLog) and `mathbuddy` (progress) databases with indexes and sample fares and notices.
- **Mathbuddy:** linear equations (brackets, both sides, fractions, any letter, with a check step) and percentages (of, what percent, increase/decrease, percent change); optional anonymous progress saving; 6 new tests.
- **BreakBoard web planner** (`03-gym-scheduler/web/`): upload a Dayforce CSV, set coverage per area, see the timeline, download CSV or print. Same results as the Python planner, checked by a shared test.
- **Bandit Breaker:** Island 1 (Bandit Cove) builds itself; Chief Razorfang boss with 3 phases, shared rewards and a cosmetic drop; boss health bar; bandit AI shared with boss adds.
- **Store readiness** for RideEasy and Drecoszns: pinned dependencies, icons, splash screens, `eas.json`, store listings, privacy policy pages and `docs/STORE-SUBMISSION.md`. Both apps bundle for iOS and Android.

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
