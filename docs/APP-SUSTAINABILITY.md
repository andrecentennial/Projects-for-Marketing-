# Building apps that last 5–10 years

Platforms, AI tools and app stores will keep changing. These are the habits that keep an app useful through that, and how this repo already follows each one.

## 1. Own your audience and your data
Followers on TikTok or YouTube belong to the platform; one rule change can cut your reach overnight. An email list and your own website belong to you.
- **In this repo:** the Links page collects emails and sends every visitor to sites you control. Studio and Growth keep your data on your device, with Back up/Restore and CSV export.
- **Next:** pick an email service, set `newsletter.formAction`, and put the Links page in every bio.

## 2. Build on open standards, not one vendor
The web, HTML, JSON, CSV and calendar (.ics) files will still open in 10 years. A proprietary format may not.
- **In this repo:** the toolkit is installable web apps; data is JSON and CSV; the plan exports to any calendar.

## 3. One source of truth, many outputs
When facts or prices live in one file, a change reaches the website, app, game and video scripts at once.
- **In this repo:** each `website/content.json` feeds its site, its app and Content Studio's scripts.

## 4. Make change cheap with adapters
Platforms will rename APIs, add audits or shut down. Keep each outside service behind one small adapter, so a change means editing one file.
- **In this repo:** `connectors/registry.js` and the adapter shape in `connectors/README.md`; platform limits in `lib/platforms.js`.

## 5. Earn trust with sources, privacy and safety
People and institutions such as schools, transit agencies and installers buy from those they trust. That trust lasts longer than any trend.
- **In this repo:** every public fact has a source and an "as of" date; privacy notices; least-data designs; safety interlocks in CourtCommand.

## 6. Use AI to speed up, keep humans in charge
AI will write drafts, edit video and answer users. Apps that last use it for speed but check facts, label AI content where platforms ask, and never let it make safety, money or grading decisions alone.
- **In this repo:** Mathbuddy's arithmetic comes from a tested solver, never the AI. Studio drafts scripts, and you approve every post.

## 7. Work offline and on any device
Phones, laptops and whatever comes next. Apps that load fast, work offline and resize cleanly reach more people, including those with weak connections, like Jamaica's rural areas or Northern Ontario.
- **In this repo:** the toolkit works offline; sites are tested at phone and desktop sizes.

## 8. Accessibility is reach
Captions on every video, readable contrast and screen-reader labels widen your audience, and accessibility laws keep growing.
- **Next:** burn captions into every short video (most platforms also auto-caption; check them).

## 9. Keep running costs near zero until revenue exists
Static hosting (GitHub Pages) is free, and on-device apps have no server bill. Add paid services only when a paying customer needs them.

## 10. Automate the boring checks
Tests, content checks and dependency updates run on their own, so the project stays healthy even in busy school weeks.
- **In this repo:** GitHub Actions on every push and monthly, plus Dependabot.

## 11. More than one way to earn
Each plan mixes subscriptions, licences, leads or cosmetics, so one platform or customer leaving doesn't end the business.

## 12. Measure, then double down
Post consistently, measure a week later, and keep what works. The Growth Tracker exists for this.

---

## Roadmap for the Creator Toolkit

**Next 3 months**
- YouTube connector: post Shorts straight from Studio (public posting works without an audit).
- Hook ideas from AI in Studio: generate several hooks from the same sourced fact, then you choose one.
- Growth: a weekly reminder to log results, and goals ("1,000 followers by June").

**6–12 months**
- Instagram Reels connector (your own account needs no App Review).
- TikTok connector, tested privately, then apply for TikTok's audit.
- Optional sync between phone and laptop through your own free database (for example the MongoDB account you already have), so Back up/Restore becomes automatic.
- Pull view counts automatically from the YouTube Data API instead of typing them.

**1–3 years**
- Open the toolkit to other student creators as a product: a free tier and paid connectors.
- Turn each project's best videos into a short course or case study for your portfolio.

**5–10 years**
- Keep the core rules: own the audience, open formats, adapters for every platform, sourced facts. Whatever new platforms appear, add one adapter and keep going.

## Tools that pair well with the toolkit

| Job | Phone | Laptop |
|---|---|---|
| Edit short videos and add captions | CapCut, or the platform's own editor | DaVinci Resolve (free), CapCut desktop |
| Record your screen for demos | Built-in screen recorder (iOS and Android) | OBS Studio (free) |
| Thumbnails and cover images | Canva | Canva, Figma |
| Audio | A clip-on microphone is the best single upgrade | Same, plus a quiet room |
