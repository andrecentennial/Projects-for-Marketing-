# Security

## Reporting a problem

If you find a security or privacy problem in any of these projects, please don't open a public issue. Use GitHub's private reporting instead: **Security → Report a vulnerability** on this repository. Expect a reply within 5 business days.

## Rules every project follows

- **No secrets in the repo.** API keys, Stripe keys, database passwords and `.env` files stay out of Git (`.gitignore` blocks `.env`). Use `.env.example` to show which settings are needed. If a secret is ever committed, rotate it immediately; deleting the commit is not enough.
- **No real personal data in the repo.** Sample files use made-up names. Never commit a real Dayforce export, rider list or student record.
- **Card data never touches our servers.** NorthRoute uses Stripe; cards are stored by Stripe, not in our database.
- **Least data.** Collect only what a feature needs, and say why in the app's privacy notice.
- **Hardware stays in simulation** (CourtCommand) until the facility, the equipment maker and a licensed electrician approve a real connection.
- **Server decides game outcomes** (Bandit Breaker), so exploiters can't change damage or rewards from their client.
- **Dependencies are watched.** Dependabot opens monthly update pull requests; review and merge them.
