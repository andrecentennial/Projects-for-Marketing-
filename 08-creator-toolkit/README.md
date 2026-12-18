# 08 · Creator Toolkit

Three apps for promoting the projects in this repo on YouTube, TikTok, Instagram and LinkedIn. They run in any browser, install on a phone or laptop, and work offline.

| App | What it does | Open |
|---|---|---|
| **Content Studio** | Builds a ready-to-film script, shot list, caption and hashtags for each project and platform from the project's sourced facts. Plans 4 weeks of posts and adds them to your calendar. | `studio/` |
| **Growth Tracker** | Log views, likes, follows, link clicks and leads per post. Shows trends, compares platforms and projects, and says what to do next. CSV import and export. | `tracker/` |
| **Links page** | Your link-in-bio. Lists every project with its latest news, your social profiles and an email sign-up. Edit `links/links.json`. | `links/` |

Live (after GitHub Pages is on): `https://andrecentennial.github.io/Projects-for-Marketing-/08-creator-toolkit/`

## Daily use

1. **Studio:** pick a project and a platform, film the script, copy the caption, post.
2. Use the **tracked link** (or "link in bio") so you can see which post sent each visitor.
3. Mark the post "posted", then a week later tap **Log results** and enter the numbers in **Growth**.
4. Once a month, read Growth's "What to do next" and adjust the plan.

## Set up your Links page

Edit `links/links.json`:
- `socials`: paste your YouTube, TikTok, Instagram and LinkedIn profile links. Empty ones are hidden.
- `newsletter.formAction`: the form address from an email service you sign up for (most have a free tier). Leave it empty to hide the sign-up.
- `analytics.goatcounter`: optional. Your GoatCounter site code, for privacy-friendly visit counts.

## Moving data between phone and laptop

Data is saved on each device. Tap **Back up** on one, then **Restore** on the other. Your data is never sent to a server.

## Code

- `lib/`: shared logic (scripts, calendar, metrics, UTM links, platform limits), tested by `npm test`.
- `connectors/`: the auto-posting plan and what each platform requires.
- Platform text limits live in `lib/platforms.js`. Check them once a year.
