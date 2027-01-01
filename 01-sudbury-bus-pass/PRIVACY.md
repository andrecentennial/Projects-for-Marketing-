# NorthRoute privacy notice — DRAFT

> Draft for planning. Have it reviewed (for example by a lawyer or your college's legal clinic) and match it to the real app before launch. In Canada, the federal private-sector privacy law is PIPEDA.

**What we collect:** your name, email, fare type (adult, student, senior) and your passes and ride history.
**What we don't collect:** your card number. Payments go through Stripe, which stores your card; NorthRoute only sees the last four digits and the card brand.
**Face ID / fingerprint:** handled by your phone. NorthRoute only learns "unlocked" or "not unlocked"; your face or fingerprint data never leaves the device.
**Location:** only if you open "Buses near me" and say yes. Your phone uses it to find the closest stops; it is never sent to us or stored. We only receive the ID of the stop you choose, to look up its bus times. Location is used only while the app is open, never in the background. You can say no and search for a stop by name instead.

**Bus times:** live bus positions, arrival times and alerts come from the City of Greater Sudbury's open data. Contains information licensed under the Open Data Licence – City of Greater Sudbury. NorthRoute is not run by the City or GOVA.

**Pass reminders:** off unless you turn them on in Account. They are scheduled on your phone itself; nothing is sent to us or to a push service.

**Download my data:** Account → Download my data gives you everything NorthRoute holds about you (name, email, fare type and passes). Secrets such as password and recovery-code hashes are never included.
**Saved on your phone:** a copy of your passes (name, rides left, expiry date) is kept in your phone's secure storage so they open with no signal. The code on screen while you board is kept there too until it runs out, and so are the stops you star; the stops never leave your phone. Your recovery code is never stored by us in readable form; we keep only a scrambled fingerprint of it. Your password is never stored in readable form either: we keep only a salted, scrambled fingerprint of it (scrypt), so nobody at NorthRoute can see it.

**Staying signed in:** each signed-in phone has a sign-in record on our server: a random key, when it started, and when it ends (a year after you last used the app). Only one phone is signed in at a time; signing in on another ends the first. We don't store your IP address or device details with it. Sign-in runs on Better Auth, open-source software on our own server, so no sign-in data goes to another company.

**Using NorthRoute in a web browser:** the web version (dreco-projects.vercel.app/01-sudbury-bus-pass/app/) keeps your sign-in, your saved passes, starred stops and language in that browser's own storage on your device, instead of the phone's secure storage. Signing out removes them. On the web, card payments happen on Stripe's own checkout page: you type your card there, never into NorthRoute. Stripe's Back link returns you to NorthRoute with nothing charged. Location for "Buses near me" is asked for by your browser, and used only as described above. Pass reminders are phone-only.
**Crash reports:** if the app or our server runs into an error, an automatic report goes to our error-monitoring service, Sentry (servers in the United States), so we can fix it. A report holds the app version, phone model and system version, and what went wrong. It never includes your name, email, passes, payment details, location, sign-in code or IP address.
**Why:** to sell and show your passes, and to restore them on a new phone.
**Who sees it:** the transit agency you ride with (for fares and refunds) and our payment and hosting providers. We never sell personal information.
**Password reset emails:** if you tap Forgot password, your email address and a 6-digit code are sent through Resend, an email delivery service, so the code can reach you. The code expires after 15 minutes.

**Server hosting:** the NorthRoute server runs on Render in the United States (Oregon).
**The website itself:** hosted on GitHub Pages. GitHub may log visitors' IP addresses to keep the service secure. The page loads its fonts from Google Fonts, so Google can see your IP address. No ads, no analytics, no tracking cookies.
**AI:** NorthRoute doesn't use AI.
**Where it's stored:** during testing, MongoDB Atlas on Amazon Web Services in the United States (Virginia). Before public launch it moves to a Canadian region (AWS Montréal).
**Your choices:** delete your account any time in the app (Account → Delete account); it happens straight away. To see or correct your information, use the support page (website/support.html).
**Contact:** [privacy email to add before launch]
