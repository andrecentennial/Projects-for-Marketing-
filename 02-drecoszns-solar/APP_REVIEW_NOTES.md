# App Store review notes: Drecoszns

Paste the "Notes for the reviewer" section into App Store Connect → App Review Information.

## Notes for the reviewer

- No account and no sign-in. Everything is worked out on the phone and nothing is sent to a server.
- Pick a country and area, type a monthly bill in kWh, and the estimate updates as you type. Shade and roof direction change the panel count and the savings range.
- There are no purchases.

## Before you submit (checklist)

| Common rejection | Drecoszns |
|---|---|
| Stripe used to unlock app features | No payments. |
| No Sign in with Apple / can't delete account | No accounts at all. |
| Website in a box | Native app, not a web view. |
| Demo login broken | Nothing to log in to; works offline. |
| Broken on iPad | Runs full-size on iPad (`supportsTablet: true`); the layout stays a readable width and centres. Take iPad screenshots too (App Store Connect asks for them). |
| Screenshots don't match | Take them from the build you submit. |
| "Coming soon" screens | None. |
| Dead support links | Support URL: `https://andrecentennial.github.io/Projects-for-Marketing-/02-drecoszns-solar/website/support.html`. Privacy URL: `.../privacy.html`. Both are linked at the bottom of the app. |
| No report button | Not needed: no user posts. |
| Restore is broken / paid features not marked | No purchases. |
