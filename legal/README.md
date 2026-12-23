# Legal pack

Drafts to plan the launch. **Not legal advice.** Have them reviewed before real users or real money.

| File | What it is |
|---|---|
| [TERMS.md](TERMS.md) | Terms of Service for every app and site, with a note for each product. Published at `legal/terms.html`. |
| [IP-AND-NAMES.md](IP-AND-NAMES.md) | Name clashes found, other brands' names we use, and how to protect your own work. |
| [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) | Licences of the open-source packages the apps use. Regenerate with `python3 tools/third_party_notices.py`. |
| Each app's `PRIVACY.md` / `privacy.html` | Privacy notices (already in each project). |

## Public template repos

All of these can legally be copied and changed. Check the licence's attribution rule before you copy text.

### For your users (Terms, privacy, acceptable use)

| Repo | Licence | Good for | Attribution |
|---|---|---|---|
| [github/site-policy](https://github.com/github/site-policy) | CC0 1.0 | Terms of Service, acceptable use, DMCA/takedown process, privacy statement. The most complete set. | None needed. Doesn't let you use GitHub's trademarks. |
| [basecamp/policies](https://github.com/basecamp/policies) | CC BY 4.0 | Short, plain-English terms, refund, cancellation, privacy and use-restrictions policies. Archived (no longer updated). | Credit "Adapted from the Basecamp open-source policies / CC BY 4.0". |
| [Automattic/legalmattic](https://github.com/Automattic/legalmattic) | CC BY-SA 4.0 | WordPress.com terms, privacy policy, DMCA notice. | Credit Automattic, **and** share your edited version under CC BY-SA too. |
| [creativecommons/policies (cc-archive)](https://github.com/cc-archive/policies) | CC0 | Website terms, **trademark policy**, privacy policy. | None needed. |

### For you (business deals, contractors, partners)

| Source | Licence | Good for |
|---|---|---|
| [Common Paper standards](https://commonpaper.com/standards/) ([GitHub](https://github.com/CommonPaper)) | CC BY 4.0 | Mutual NDA, cloud service (SaaS) agreement, SLA, data processing agreement, pilot agreement, design partner agreement, professional services, partnership, **independent contractor** agreement. Written by a committee of lawyers to be fair to both sides. |
| [open-agreements](https://www.npmjs.com/package/open-agreements) | Per template (Common Paper ones are CC BY 4.0) | Common Paper templates as fill-in-the-blanks files. |

**Which to use when:**

- Someone helps build an app → Common Paper **Independent Contractor Agreement** (make sure it assigns IP to you).
- Pitching to GOVA, the gym or a solar installer → Common Paper **Mutual NDA**, then a **Pilot Agreement** or **Design Partner Agreement** for a trial.
- Selling BreakBoard or CourtCommand to a business → Common Paper **Cloud Service Agreement** + **DPA** (because you'd hold their staff data).

## How TERMS.md was made

Written from scratch for these products, following the section list of a typical app Terms of Service (acceptance, licence, eligibility, billing, your content, recording others, third parties, acceptable use, IP, disclaimers, liability, indemnity, termination, app store terms, governing law, disputes, local notices, changes). It doesn't copy text from the repos above, so it needs no attribution. If you later paste in text from one of them, add that repo's credit line at the bottom.

Ontario-specific choices: no forced arbitration or class-action waiver for consumers (Ontario's Consumer Protection Act, 2002 makes those clauses invalid for consumers), and consumers keep their home-country rights (Jamaica, Quebec, US, EU).
