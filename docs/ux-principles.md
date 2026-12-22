# The 20 principles of UX & animation, project by project

`tools/ux_check.py` measures the principles a tool can measure, on all 17 pages (phone and laptop sizes) and in both phone apps, on every push. The other eight need human eyes; they were reviewed by hand and are marked **reviewed**.

Run it yourself: `python3 tools/ux_check.py` (needs Playwright, like the accessibility check).

**Status on 2026-12-22:** every measured principle passes. The first run found 24 failures and 104 warnings; all were fixed or turned out to be the checker being too strict (and the checker was corrected).

## Animation principles

| # | Principle | Where it's needed | Status |
|---|---|---|---|
| 1 | Squash & stretch | Buttons when pressed (all sites and apps); hits in Bandit Breaker | Buttons shrink slightly when pressed. **Added:** a combo finisher now shoves the bandit back. |
| 2 | Anticipation | Anything that happens after a wait: enemy attacks, gym equipment, activating a ride | Already there: bandits and the boss flash red before every attack; CourtCommand asks you to confirm each area is clear (and to hold the button in hold-to-run mode); RideEasy asks "Is your bus here?" before starting the 5-minute code. |
| 3 | Staging the focus | Every landing page's first screen | **Measured.** **Added:** a "Try it with your schedule" button on BreakBoard and "Try the simulator" on CourtCommand (they had none above the fold on phones). |
| 4 | Pose to pose | Scroll scenes | Already there: keyframed scenes on Drecoszns (sun climbs), CourtCommand (curtains lower) and RideEasy (route stops light up). Not needed in the tools. |
| 5 | Follow through | Things that pop in | Drecoszns' buttons spring back. **Added:** Bandit Breaker damage numbers pop past full size and settle. |
| 6 | Slow in & slow out | Every transition | **Measured:** no linear easing on one-off transitions anywhere. |
| 7 | Moving in arcs | Anything that flies | **Added:** damage numbers curve up and away instead of rising in a straight line. Not needed elsewhere (nothing else flies). |
| 8 | Secondary action | Moments worth celebrating | Already there: floating glyphs and a glow that follows the pointer in each hero; confetti when BreakBoard covers every area and when a Mathbuddy student solves a problem without hints. |
| 9 | Snappy timing | Button and menu feedback | **Measured:** 100–500 ms; section fade-ins (up to 700 ms) count as scenery, not feedback. |
| 10 | Exaggerated feedback | Every button, every hit | **Measured.** **Fixed:** missing hover/press states on CourtCommand's event buttons, BreakBoard's buttons, Mathbuddy's examples and Send, the Studio's chips, the banners' close button, the portfolio's case studies; 12 app buttons that gave no sign of a tap now dim when pressed. **Added:** enemies flash white when hit. |
| 11 | Solid drawing in 3D | Cards and the game | Cards tilt in 3D under the pointer on the sites; Bandit Breaker is 3D. Not needed in the tools. |
| 12 | Overall appeal | Everything | **Reviewed**, but this one is decided by real people. Five users trying each project would say more than any tool. |

## UX laws

| # | Principle | Where it's needed | Status |
|---|---|---|---|
| 13 | Fitts's law | Phone menus and the main action | **Measured.** Phone menus sit at the bottom, in thumb reach. **Added:** a "+ Log a post" button at the top of the Growth tracker. |
| 14 | Bigger hit areas | Everything tappable | **Measured:** at least 24 px everywhere (WCAG 2.5.8) and 44 px on phones (Apple's guideline). **Fixed:** banner links (21 px), "Back to…" links (20 px), Mathbuddy's Try it first toggle, the toolkit's tabs and chips, and RideEasy's fare-type chips (tappable text, now real buttons). New `Tap` component in both apps guarantees 44 pt and press feedback. |
| 15 | Hick's law | Menus and button groups | **Measured:** no group over 7 choices. **Fixed:** Mathbuddy's examples cut from 8 to 6. Menus have 3–5 items. |
| 16 | Miller's law | Forms and long lists | **Measured.** **Fixed:** the Growth tracker's 12 fields are now "the post" (5) and "Numbers after 7 days" (7). |
| 17 | Doherty threshold | Every interaction | **Measured** with the browser's own interaction timing: real clicks respond in about 25–60 ms; the limit is 400 ms. |
| 18 | Postel's law | Anything people type | **Measured** on forms. Already there: Mathbuddy accepts `4`, `x = 4`, `8/2`, `.5` and `25%`; RideEasy's recovery code ignores case, spaces and dashes; email fields bring up the email keyboard. |
| 19 | Jakob's law | Links, focus, buttons | **Measured:** links in text are underlined, every control shows a focus ring when tabbing, buttons show a pointer. |
| 20 | Frequency of use | The most-used action in each tool | **Measured.** RideEasy opens straight to your pass with Face ID; Mathbuddy's input is in the first screen; BreakBoard's "Try sample data" and file picker are first; **added** the tracker's log button. |
