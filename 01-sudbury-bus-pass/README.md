# 01 — Sudbury Bus Pass (working name: **NorthRoute Sudbury**)

🌐 **Website:** [`website/index.html`](website/index.html) · live at https://andrecentennial.github.io/Projects-for-Marketing-/01-sudbury-bus-pass/website/ once GitHub Pages is on

A transit pass app built around three ideas: **open → Face ID → pass on screen in under 2 seconds**, enter your card **once**, and pay with **Apple Pay / Google Pay**.

> ⚠️ This is a concept/demo app. Real GOVA fares can only be sold through the City of Greater Sudbury's fare system. The QR code this app shows is a **demo** and will not work on a GOVA farebox. See [../CONTACTS.md](../CONTACTS.md) for how to pitch it to the City.

## What it does better (the pitch)

| Pain point riders report | This app |
|---|---|
| Too many taps to reach the pass | Pass is the home screen. Face ID unlocks straight to it. |
| Re-entering card details | Card saved securely with Stripe after first purchase; Apple Pay / Google Pay one-tap |
| Confusing activation (5-minute QR expiry, activating too early) | Big "Activate when bus arrives" button with a live countdown ring and a warning before it expires |
| Fare type confusion | Fare type shown on every screen; reduced-fare request built into onboarding |
| Lost passes when deleting account | Passes live on the server tied to your account, not the device |

## Architecture

```
Expo app (iOS + Android)                 Node/Express server            Services
┌───────────────────────┐   HTTPS/JSON   ┌────────────────────┐        ┌─────────┐
│ Face ID gate          │ ─────────────▶ │ /api/payment-sheet │ ─────▶ │ Stripe  │
│ Wallet (QR + passes)  │                │ /api/passes        │        └─────────┘
│ Buy pass (PaymentSheet│ ◀───────────── │ /api/me            │ ─────▶ ┌─────────┐
│   + Apple/Google Pay) │                └────────────────────┘        │ MongoDB │
│ SecureStore (token)   │                                              └─────────┘
└───────────────────────┘
```

**Security rules this project follows**
- Card numbers never touch our app or server. Stripe's PaymentSheet collects them; we only store Stripe's `customerId`.
- The phone stores only a session token, in the iOS Keychain / Android Keystore (`expo-secure-store`).
- Face ID is a local unlock; it never sends biometrics anywhere.
- Secrets live in `server/.env` (never committed).

## Run it

```bash
# 1. App
cd 01-sudbury-bus-pass
npm install
npm run setup          # installs Expo-compatible versions of native modules
cp .env.example .env   # add your Stripe *test* publishable key
npx expo start         # scan the QR with Expo Go

# 2. Server (second terminal)
cd server
npm install
cp .env.example .env   # add Stripe test secret key + MongoDB URI
npm run dev
```

> Apple Pay and Stripe's native module need a **development build** (`npx expo run:ios` or `eas build --profile development`), not plain Expo Go. Everything else works in Expo Go.

## What riders asked for

Checked against App Store reviews of the City's GOVA Pass app, Token Transit and other bus ticket apps.

| Complaint in reviews | NorthRoute |
|---|---|
| Logged out at the stop, details typed again each time | Stays signed in; Face ID opens the pass |
| An activated ticket vanishes before the driver sees it | The running code survives leaving the screen, closing the app and losing signal |
| Live bus times open in a browser | "Buses near me" is in the app: live times, delays, detours and starred stops |
| Card details typed for every purchase | Card saved once with Stripe, Apple Pay and Google Pay |
| Useless without internet | Day and monthly passes open offline for up to 3 days |

## Next steps

- [ ] Trip planner screen
- [ ] Reduced-fare verification (upload ID, staff approve)
- [ ] Reminder the day before a 31-day pass expires
- [ ] Real fares need an agreement with GOVA Transit; until then every pass is a demo
