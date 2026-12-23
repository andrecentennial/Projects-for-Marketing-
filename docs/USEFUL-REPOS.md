# Repos and sources that actually help these projects

The answer to "find repos that would actually help with my projects". Each one is here for a specific job in a specific project, with what was taken from it. Checked December 2026.

## Already applied

| Source | Used for | What changed |
|---|---|---|
| [OWASP Cheat Sheet Series](https://github.com/OWASP/CheatSheetSeries) (Forgot Password, Password Storage) | NorthRoute sign-in | No automatic sign-in after a reset, a "password changed" email, a per-account limit on reset emails, the new password typed twice, and stronger scrypt settings that upgrade old passwords at sign-in |
| [mobile-dev-inc/maestro](https://github.com/mobile-dev-inc/maestro) | NorthRoute tests | Four tap-through test flows and stable `testID`s (see [E2E-TESTING.md](E2E-TESTING.md)) |
| [dequelabs/axe-core](https://github.com/dequelabs/axe-core) | Every website | The accessibility checker in CI (already in use) |

## Next, by project

**NorthRoute (bus pass)**
- **Greater Sudbury Transit GTFS + GTFS Realtime** (on [Mobility Database](https://mobilitydatabase.org/feeds/gtfs/mdb-737) and [Transitland](https://www.transit.land/feeds/f-f0q2-greatersudburytransit~rt)): the city publishes its schedules and live vehicle positions, trip updates and service alerts. That's enough for a "next bus at my stop" screen and real service alerts, instead of notices typed into the admin panel. Read the City's open-data licence first.
- [MobilityData/gtfs-realtime-bindings](https://github.com/MobilityData/gtfs-realtime-bindings): the official library to read those live feeds on the server.
- [OWASP/masvs](https://github.com/OWASP/masvs): the industry security checklist for mobile apps. Worth one pass before the App Store.
- [bluesky-social/social-app](https://github.com/bluesky-social/social-app): a large, real Expo app that's open source. Good to read for how a big team handles translations, over-the-air updates and app-store builds.

**Drecoszns (solar)**
- [NREL PVWatts API](https://developer.nrel.gov/docs/solar/pvwatts/v8/): the industry-standard solar production estimate. Use it to cross-check Drecoszns' numbers for locations it covers.
- [NRCan photovoltaic potential maps](https://natural-resources.canada.ca/energy-sources/renewable-energy/photovoltaic-potential-solar-resource-maps-canada): Canada's own solar data. Credit NRCan when you use it.
- [pvlib/pvlib-python](https://github.com/pvlib/pvlib-python): the open-source solar modelling library researchers use, for checking shade and tilt maths.

**Quotie (math tutor)**
- [josdejong/mathjs](https://github.com/josdejong/mathjs): solving and simplifying expressions, a cross-check on the tutor's own engine.
- [KaTeX/KaTeX](https://github.com/KaTeX/KaTeX): fast, clean math formatting on the page.

**Bandit Breaker (Roblox)**
- Already tested the right way: standalone Luau tests run in CI. [jsdotlua/jest-lua](https://github.com/jsdotlua/jest-lua) is Roblox's own test framework, but it only runs inside Roblox Studio, so it would be for testing game objects later, not a replacement.
- [rojo-rbx/rojo](https://github.com/rojo-rbx/rojo): already used to keep the game's code in Git.

**Translations (all apps)**
- [Weblate](https://github.com/WeblateOrg/weblate) or Crowdin (free for open-source projects): let native speakers fix the machine-assisted Chinese, Punjabi, Spanish and Tagalog in NorthRoute without touching code.

## Not added, and why

- Big starter templates (Ignite, Obytes): good for a new app, but swapping one in now would mean rewriting working apps.
- Detox (another mobile test tool): Maestro does the same job with less setup on Expo.
