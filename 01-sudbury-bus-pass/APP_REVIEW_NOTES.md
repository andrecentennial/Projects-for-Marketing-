# App Store review notes: NorthRoute

Paste the "Notes for the reviewer" section into App Store Connect → App Review Information.
The checklist below follows the most common reasons Apple rejects new apps.

## Notes for the reviewer

- **Signing in:** no password and no demo account needed. Tap "Get started", type any name and any email address, and the app opens. To test "New phone? Restore my passes", use the email you just signed up with and the recovery code shown after sign-up.
- **Buying a pass:** this build runs in test mode, so no real payment is taken. Tap "Buy a pass", choose any pass and pay; the pass appears in the wallet.
- **Why payments use Apple Pay / Stripe and not in-app purchase:** passes are bus fares, used on a physical bus outside the app (App Review Guideline 3.1.3(e), goods and services used outside the app).
- **Deleting an account:** Wallet → "Account · help · sign out · delete account" → Delete account. It happens at once in the app.
- **Face ID:** used only to open the wallet; the app gets "unlocked" or "not unlocked" back from iOS.
- **No signal:** time passes can be shown offline ("Show pass"). Turn on Airplane Mode after buying a day pass to see it.

## Before you submit (checklist)

| Common rejection | NorthRoute |
|---|---|
| Stripe used to unlock app features | Fine: fares are a real-world service (3.1.3(e)). |
| No Sign in with Apple | Not required: there is no Google, Facebook or other third-party sign-in. |
| Can't delete account | Done: Account → Delete account (server removes rider, passes and saved cards). |
| Website in a box | Native app, not a web view. |
| Demo login broken | No login needed. **The server must be awake**: Render's free plan sleeps after 15 minutes and the first request can fail. Move rideeasy-api to a paid instance (about US$7 a month) before submitting. |
| Broken on iPad | iPhone-only (`supportsTablet: false`); iPad runs it in iPhone mode. Test it once on an iPad simulator. |
| Screenshots don't match | Take screenshots from the build you submit, not from the website. |
| "Coming soon" screens | None in the app. |
| Dead support links | Support URL: `https://andrecentennial.github.io/Projects-for-Marketing-/01-sudbury-bus-pass/website/support.html`. Privacy URL: `.../privacy.html`. Add a real contact email before launch. |
| No report button | Not needed: riders can't post anything other people see. |
| Restore is broken | Passes are not in-app purchases; "Restore my passes" uses email + recovery code. |
| Paid features not marked | Every pass shows its price before you pay. |

**Biggest remaining risk:** Apple may treat a transit app with test-mode payments and no agency partner as a demo (guideline 2.1). Submit once the GOVA Transit (or other agency) agreement and live Stripe keys are in place, or ship first to TestFlight for testers.
