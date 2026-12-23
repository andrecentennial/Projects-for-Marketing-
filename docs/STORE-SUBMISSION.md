# Publishing the phone apps (NorthRoute and Drecoszns)

Both apps are ready to build: pinned dependency versions, icons, splash screens, store build settings (`app.json`, `eas.json`), store listings (`STORE-LISTING.md` in each app) and privacy policy pages. They were checked by bundling for iOS and Android with no errors.

## What you need (your accounts; nobody else can open these)

| Account | Cost (checked Dec 2026) | Notes |
|---|---|---|
| Apple Developer Program | US$99 a year | Renews yearly. Needed for TestFlight and the App Store. |
| Google Play Console | US$25 once | Personal accounts made after Nov 13, 2023 must run a **closed test with at least 12 testers for 14 days in a row** before the app can go public. |
| Expo account (EAS) | Free tier | Builds the apps in the cloud, so you don't need a Mac for iOS. |

Start recruiting your 12 Android testers now (classmates, family, the gym team), since the 14-day clock starts only once they've opted in.

## Steps

From each app folder (`01-sudbury-bus-pass` or `02-drecoszns-solar`):

1. `npm install` and `npm install -g eas-cli`, then `eas login`.
2. `eas init`: links the app to your Expo account (adds a project id to `app.json`; commit it).
3. **Test build:** `npm run build:preview`. Installs on your own phone through a link.
4. **Store build:** `npm run build:store`. Version numbers go up automatically.
5. **Submit:** `npm run submit`. EAS asks for your Apple and Google sign-ins in its own window.
6. In App Store Connect and Play Console, paste the text from `STORE-LISTING.md`, add screenshots (list in the same file) and the privacy policy URL.
7. Apple: send to TestFlight first, then for review. Google: closed test → 14 days → apply for production.

## NorthRoute only

- Set the server address before building: replace `https://YOUR-NORTHROUTE-API.example.com` in `eas.json` with where the NorthRoute server runs (see `01-sudbury-bus-pass/server`).
- Apple Pay needs a **Merchant ID** (`merchant.com.andreblake.northroute`) set up in your Apple Developer account and connected in Stripe.
- Keep NorthRoute on **TestFlight and closed testing** until a transit agency agrees to a pilot. It is independent of GOVA Transit, and selling real fares needs the agency's agreement.

## Apple's age rating questions
Apple's ratings are now 4+, 9+, 13+, 16+ and 18+, and App Store Connect asks new required questions about in-app controls, capabilities, medical or wellness topics and violent themes. Answer them under **App Information** for each app before the first upload. Both apps should rate **4+**: no user-generated content, no chat with strangers, no AI chatbot in either app.

## Before you press "Submit for review"

- [ ] Privacy policy reviewed and its contact email filled in (`PRIVACY.md` and `website/privacy.html`)
- [ ] Data hosting matches the policy: your MongoDB cluster is in AWS us-east-1 (Virginia), but the NorthRoute and Quotie policies say "Canadian data centres". Either create the production cluster in a Canadian region (AWS ca-central-1, Montreal) or change that sentence.
- [ ] Screenshots taken on a real device
- [ ] App tested on at least one iPhone and one Android phone
- [ ] Support URL: the app's website page works
