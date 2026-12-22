# Future-proofing for 2027–2028

What is changing in marketing and app platforms, what this repo now does about each change, and a calendar to keep it current. Checked December 2026.

## 1. Search answers instead of sending clicks

**What's changing:** Google's AI Overviews and AI Mode answer questions on the results page. A SparkToro study found US zero-click searches reached 68% in early 2026 ([Search Engine Land](https://searchengineland.com/google-zero-click-searches-2026-study-479717)). Google's own guide (May 15, 2026) says its AI features run on the normal search index, so ordinary SEO is still the foundation: unique, useful content that crawlers can read. It also says files like `llms.txt` and special AI markup aren't needed ([Google Search Central](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)).

**Done here:**
- Every project page now has its facts, prices and FAQ **in the HTML itself** (`tools/bake_content.py`), not only loaded by JavaScript. Crawlers and AI assistants that don't run scripts still see them.
- Each page has a search description, a canonical link, link-preview tags and a share image (`og.png`), plus standard schema.org data (`SoftwareApplication`, `MobileApplication` or `VideoGame`) for rich results.
- `sitemap.xml` lists every page.
- Every fact has a named source, a link and an "as of" date. AI answers favour specific, sourced pages, and this is the one thing competitors can't copy quickly.
- **Not done on purpose:** no `llms.txt`. Studies found AI search crawlers almost never request it ([Ahrefs](https://ahrefs.com/blog/llms-txt/)).

**You do:** when Pages is live, add the site to Google Search Console and Bing Webmaster Tools and submit `sitemap.xml`. Search Console now reports clicks from AI Overviews and AI Mode.

## 2. Search moves into social apps

**What's changing:** 49% of US consumers surveyed have used TikTok as a search engine, up from 41% in 2024 ([Adobe Express survey](https://www.adobe.com/express/learn/blog/using-tiktok-as-a-search-engine)). YouTube Shorts now run up to 3 minutes ([YouTube Help](https://support.google.com/youtube/answer/15424877)). Instagram Reels can be longer, but Reels over 3 minutes aren't recommended to new audiences ([Buffer](https://buffer.com/resources/instagram-reels-length)).

**Done here:** Content Studio gives each project a **search phrase** (for example "Sudbury bus pass app"). It goes on screen in the first 3 seconds, starts every caption, and goes into YouTube titles. The shot lists now include burned-in captions, since many people watch muted. Recommended lengths are updated per platform.

**You do:** type each search phrase into TikTok's and YouTube's search boxes every few months, and switch to the wording they suggest (edit `08-creator-toolkit/lib/projects.js`).

## 3. AI-made content must be labelled

**What's changing:** the EU AI Act's transparency rules (Article 50) apply from August 2, 2026. People must be told when they are talking to an AI, and realistic AI-made content must be disclosed ([Goodwin](https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force)). TikTok, YouTube and Instagram each have their own AI labels.

**Done here:**
- Mathbuddy marks every AI-written hint "AI hint", and says under the input that worked steps come from its own solver and AI only writes word-problem hints.
- Content Studio has a "This video uses AI-made voices, people or scenes" switch. It adds "Made with help from AI" to the caption and says where each platform's AI label is.

## 4. Accessibility becomes a buying requirement

**What's changing:** in the US, state and local governments, including public schools, universities and transit agencies, must meet WCAG 2.1 AA for web content and apps, and their contractors are covered too ([HUB International](https://www.hubinternational.com/en-us/hub-resources/absence-management-bulletins/2026/12/ada-title-ii-web-accessibility-deadlines/)). The deadlines are April 26, 2027 for large entities and April 26, 2028 for smaller ones and special districts ([University of Arizona](https://accessibility.arizona.edu/news/doj-issues-interim-final-rule-title-ii-digital-accessibility-compliance-dates)). Ontario's AODA already requires WCAG 2.0 AA for larger organizations. RideEasy (transit agencies), Mathbuddy (schools) and CourtCommand (school gyms) all sell to these buyers.

**Done here:** `tools/a11y_check.py` runs axe-core with **WCAG 2.2 AA** rules (stricter than the 2.1 AA the law asks for) on all 15 pages, in light and dark mode, at phone and desktop widths, on every push. It found and fixed 38 problems: low-contrast colours on six sites, the toolkit and the portfolio, and two scroll areas the keyboard couldn't reach. It now reports zero.

**You do:** test once by hand with a screen reader (VoiceOver on iPhone or Mac, NVDA on Windows) before a pilot. Agencies often ask for an accessibility statement; `docs/ACCESSIBILITY.md` is the starting point.

## 5. App store rules tighten every year

**What's changing:** Apple's age ratings are now 4+, 9+, 13+, 16+ and 18+, and the rating questionnaire has new required questions ([Apple Developer](https://developer.apple.com/news?id=ks775ehf)). New personal Google Play accounts must run a closed test with 12 testers for 14 days before going public ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/14151465)).

**Done here:** `docs/STORE-SUBMISSION.md` covers both, and the apps are on Expo SDK 58, so they build against the current iOS and Android SDKs.

**You do:** run `npx expo install --fix` once a year when a new Expo SDK comes out. Each store raises its minimum SDK every year.

## 6. Platform risk is lower, but not zero

TikTok's US business now sits in a majority US-owned joint venture, finalized January 22, 2026 ([ABC News](https://abcnews.com/Business/tiktok-finalizes-deal-operating-us/story?id=129475609)), so a US ban is off the table for now. The toolkit's rule still holds: post to at least three platforms, and send people to your own Links page and email list.

## 7. Links rot and facts go stale

**Done here:** `tools/check_links.py` checks every source link once a month on GitHub, and `tools/check_content.py` warns when a fact is more than 18 months old.

---

## Yearly calendar

| When | Task | Where |
|---|---|---|
| Every month (automatic) | Tests, accessibility, stale facts, dead links | GitHub → Actions → Checks |
| Every month (15 min) | Fix any WARNING, refresh one fact, add a changelog line | `website/content.json` |
| January | Apple and Google policy updates; answer any new store questionnaires | App Store Connect, Play Console |
| March | Re-check platform text limits and video lengths | `08-creator-toolkit/lib/platforms.js` |
| Spring | Upgrade Expo SDK (`npx expo install --fix`), rebuild both apps | `01-…`, `02-…` |
| September | New EQAO math results → update Mathbuddy facts | `06-…/website/content.json` |
| Each quarter | Roblox quarterly results → update Bandit Breaker facts | `05-…/website/content.json` |
| Before any pilot | Screen-reader test, privacy review, accessibility statement | `docs/ACCESSIBILITY.md` |
