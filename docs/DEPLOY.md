# Putting the servers online

**Live now (Render free tier, deployed 2026-12-21):**

| Server | Address | Health check |
|---|---|---|
| RideEasy API | https://rideeasy-api.onrender.com | [/api/health](https://rideeasy-api.onrender.com/api/health) |
| RideEasy admin panel | https://rideeasy-api.onrender.com/admin/ | Sign in with `ADMIN_TOKEN` from Render > rideeasy-api > Environment |
| Mathbuddy | https://mathbuddy-uscx.onrender.com | [/api/health](https://mathbuddy-uscx.onrender.com/api/health) |

RideEasy uses the Atlas database user `projects-app` (read/write on `rideeasy` and `mathbuddy` only). The RideEasy app's `eas.json` already points at the live API.

> Canadian hosting: Atlas's free tier isn't offered in Montréal or Calgary, and Azure for Students only allows five US/EU regions. Options when a pilot starts: an ordinary Azure free account (Cosmos DB free tier in Canada Central), or the $50 MongoDB student credit for an Atlas Flex cluster in Montréal.

The websites are already live on GitHub Pages. Two projects also have a server:

| Server | What it does | Needs |
|---|---|---|
| RideEasy API (`01-sudbury-bus-pass/server`) | Passes, fares, notices, admin panel, Stripe test payments | MongoDB (required), Stripe test key (optional: demo mode without it) |
| Mathbuddy (`06-math-tutor-chatbot`) | Serves the tutor, saves practice progress, AI word-problem hints | Nothing required. MongoDB turns on progress, an Anthropic key turns on AI hints |

Both have a `Dockerfile` and a health check at `/api/health`. GitHub builds both images on every push (the "Server images" check), so a broken build shows up before you deploy.

## Option A: Render (free, about 15 minutes)

`render.yaml` at the repo root describes both servers.

1. **Database user.** In MongoDB Atlas, go to Database Access and add a user, for example `rideeasy-app`. Give it *readWrite* on the `rideeasy` and `mathbuddy` databases only. Copy its connection string from Connect > Drivers.
2. **Network access.** Under Network Access, allow `0.0.0.0/0` for testing, since free Render servers have no fixed IP. Tighten it later on a paid plan with static outbound IPs.
3. **Render.** Sign in to render.com with GitHub. Choose New > Blueprint and pick `Projects-for-Marketing-`.
4. **Secrets.** Render asks for the values marked `sync: false`:
   - `MONGODB_URI`: the string from step 1.
   - `STRIPE_SECRET_KEY`: a `sk_test_...` key, or leave it blank for demo mode.
   - `STRIPE_WEBHOOK_SECRET`: leave blank while `STRIPE_SECRET_KEY` is blank. If you add a Stripe key, add this at the same time (step 6): the server won't start with a Stripe key but no webhook secret, because without it fake "payment succeeded" messages could be accepted.
   - `ANTHROPIC_API_KEY`: optional. Mathbuddy caps AI answers at 6 a minute per visitor and 300 a day in total to protect your bill; change the daily cap with `AI_DAILY_LIMIT`.

   `ADMIN_TOKEN` is generated for you. Find it under the service's Environment tab.
5. **Check it.** Open `https://rideeasy-api-XXXX.onrender.com/api/health`. You should see `{"ok":true,...}`. The admin panel is at `/admin/`.
6. **Stripe webhook.** In Stripe (test mode), go to Developers > Webhooks > Add endpoint. Use `https://<your-render-url>/webhooks/stripe` with the event `payment_intent.succeeded`. Copy the signing secret into `STRIPE_WEBHOOK_SECRET` on Render.
7. **Point the app at it.** In `01-sudbury-bus-pass/eas.json`, set `EXPO_PUBLIC_API_URL` to your Render URL for the `preview` and `production` profiles, then rebuild with EAS.

Free Render servers sleep after 15 minutes without visits and take about 30–60 seconds to wake. That's fine for demos and pitches. Move to a paid instance before a real pilot.

## Option B: any host that runs Docker

Fly.io, Railway, Google Cloud Run, Azure Container Apps and AWS App Runner all work the same way. Build from the folder with the Dockerfile, set the same environment variables, and point the health check at `/api/health`.

For Canadian hosting, which the privacy notices promise before public launch:
- **Database:** create the production Atlas cluster in **AWS ca-central-1 (Montréal)**, then copy the data over with `mongodump`/`mongorestore`. The current test cluster is in AWS us-east-1 (Virginia), and the privacy notices say so.
- **Server:** run it in a Canadian region too, for example Cloud Run `northamerica-northeast2` (Toronto) or AWS App Runner `ca-central-1`.
- **Notices:** update the "Where it's stored" line in `01-sudbury-bus-pass/website/privacy.html` and `06-math-tutor-chatbot/PRIVACY.md` once you move.

## Before a real pilot

- [ ] Production Atlas cluster in Canada (paid tier for backups).
- [ ] Separate database users for RideEasy and Mathbuddy, each limited to its own database.
- [ ] Atlas network access limited to the host's outbound IPs.
- [ ] Stripe live mode approved by the agency. This needs a code change: `index.js` refuses live keys on purpose.
- [ ] Privacy notices reviewed (a college legal clinic can help) and contact emails filled in.
- [ ] Uptime check on `/api/health`, for example UptimeRobot (free).
