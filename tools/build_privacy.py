"""Write the privacy pages for the sites that didn't have one.

    python3 tools/build_privacy.py          # write them
    python3 tools/build_privacy.py --check  # fail if a page is out of date (CI)

Each page says plainly what is collected, where it goes, which outside companies are involved,
whether AI is used, how long things are kept and how to delete them. Keep it true to the code:
if a feature starts collecting something, update its entry here first.
"""
import html
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
UPDATED = "December 23, 2026"
CONTACT = ('Through <a href="https://github.com/andrecentennial">github.com/andrecentennial</a>. '
           'A privacy email address will be added before launch.')

WEBSITE = [
    ("The website itself",
     "Hosted on GitHub Pages. GitHub may log visitors' IP addresses to keep the service secure "
     "(see GitHub's privacy statement). The page loads its fonts from Google Fonts, so your browser "
     "asks Google for the font files and Google can see your IP address. There are no ads, no "
     "analytics and no tracking cookies. If you close a notice banner, your browser remembers that "
     "on your device so it stays closed."),
]

SITES = {
    "03-gym-scheduler/website/privacy.html": dict(
        name="BreakBoard", back="./",
        items=[
            ("What it reads", "From a schedule export, only each person's name, employee code, work area "
             "and shift times. Every other column is ignored."),
            ("Where it goes", "Nowhere. The web planner works inside your browser and the command-line "
             "version works on your own computer. Schedules are never uploaded to us or stored on a server. If you match the columns by "
             "hand, your browser remembers the column headings, never anything about staff."),
            ("Your responsibility", "Only use a real staff schedule if your employer allows it. The sample "
             "file uses made-up names. Your employer is responsible for its staff's information."),
            ("AI", "BreakBoard doesn't use AI."),
            ("Not affiliated", "BreakBoard reads Dayforce exports but isn't made or endorsed by Dayforce."),
        ] + WEBSITE),
    "04-gym-automation/website/privacy.html": dict(
        name="CourtCommand", back="./",
        items=[
            ("What it keeps", "Operator names and a scrambled form of each PIN (a salted hash; the PIN "
             "itself is never stored), plus a run log of which preset ran, when and by whom."),
            ("Where it goes", "Only on the gym's own computer, in files that are never uploaded. Nothing "
             "is sent to us."),
            ("Deleting", "Remove an operator with the command-line tool, or delete the run-log file to "
             "clear the history."),
            ("AI", "CourtCommand doesn't use AI."),
        ] + WEBSITE),
    "05-roblox-games/website/privacy.html": dict(
        name="Bandit Breaker", back="./",
        items=[
            ("What the game saves", "Your level, XP, unlocked moves and cosmetics, linked to your Roblox "
             "user ID. No names, emails or chat logs."),
            ("Where it goes", "Saved with Roblox's own game storage. Roblox handles accounts, payments, chat "
             "and parental controls under its own privacy policy."),
            ("Purchases", "Cosmetic only, paid in Robux through Roblox. No loot boxes or random paid rewards."),
            ("AI", "The game doesn't use AI."),
            ("Not affiliated", "Roblox is a trademark of Roblox Corporation, which doesn't make or endorse "
             "this game."),
        ] + WEBSITE),
    "06-math-tutor-chatbot/website/privacy.html": dict(
        name="Quotie", back="./",
        items=[
            ("Most problems never leave your device", "Arithmetic, equations and percentages are solved "
             "inside your browser by Quotie's own tested solver. No account, no name, no email."),
            ("AI hints (Anthropic)", "If the solver can't answer (for example a word problem) and AI help is "
             "turned on, the text you typed is sent to Anthropic, the company that makes the Claude AI "
             "model, to write a hint. AI answers are always labelled \"AI hint\" in the chat. Don't type "
             "names or personal details. So that a question someone already asked is answered at once, "
             "the server keeps the question and its hint in its memory for up to 24 hours. They are never "
             "saved to a database, and are forgotten sooner when the server restarts."),
            ("If you're not OK", "Messages that sound like a student may be at risk are never sent to the "
             "AI. Quotie shows helplines right away instead (9-8-8 in Canada, 888-NEW-LIFE in Jamaica). "
             "Those messages aren't stored."),
            ("Practice tallies", "To show your progress, the page makes a random ID for this browser and "
             "sends it with the type of problem you solved and the time. That's all: no name, no problem "
             "text. They're stored in MongoDB Atlas (Amazon Web Services, United States, during testing) "
             "and deleted automatically after 12 months. Clearing your browser's site data gives you a new ID. "
             "Finishing a practice set adds the topic and level to that tally, nothing more."),
            ("Practice set scores and streak", "Your scores and day streak for practice sets are kept only in "
             "this browser, on your device. They're never sent anywhere, and clearing the browser's site data "
             "removes them."),
            ("Error reports (Sentry)", "If the server hits an error, an automatic report goes to Sentry "
             "(United States) so we can fix it. It never includes what a student typed, a name, an email, a "
             "device ID or an IP address."),
            ("Hosting (Render)", "The Quotie server runs on Render in the United States."),
            ("Students", "Quotie is made for high-school students. We never sell student data or use it "
             "for advertising. Schools should check this page against their board's privacy rules (Ontario "
             "boards follow MFIPPA) before using it in class."),
        ] + WEBSITE),
    "08-creator-toolkit/privacy.html": dict(
        name="Creator Toolkit", back="./",
        items=[
            ("Your drafts and stats stay with you", "The Content Studio, Growth Tracker and Link hub save "
             "everything in your own browser on your device. Nothing is sent to us. Clearing your browser "
             "data deletes it, so use Back up to keep a copy."),
            ("Email sign-ups on your link page", "If you turn on the sign-up box, a visitor's email goes "
             "to the email service you connect (for example a newsletter or form service), or opens the "
             "visitor's own email app. You're responsible for that list and that service's rules, "
             "including an unsubscribe link (Canada's anti-spam law, CASL)."),
            ("AI", "The toolkit doesn't run AI itself. If you say a post was made with AI, it adds a "
             "\"Made with help from AI\" label to the caption, as many platforms now require."),
        ] + WEBSITE),
    "07-portfolio-website/privacy.html": dict(
        name="Andre Blake's portfolio", back="./",
        items=[
            ("What it collects", "Nothing. There are no forms, accounts, ads or analytics."),
            ("Links", "Project pages each have their own privacy page, linked in their footers."),
        ] + WEBSITE),
}

STYLE = ("body{font-family:system-ui,sans-serif;max-width:720px;margin:0 auto;padding:24px 16px 64px;"
         "line-height:1.55;color:#1b1d22;background:#fbfbfa}h1{font-size:28px}"
         ".note{background:#fff4d6;border-radius:10px;padding:12px 14px}a{color:inherit}"
         "p>a:only-child{display:inline-block;padding:12px 0}"
         "@media(prefers-color-scheme:dark){body{background:#121316;color:#eceef2}.note{background:#3a3320}}")


SITE_URL = "https://dreco-projects.vercel.app"


def render(site, path=""):
    e = html.escape
    # Tab icon (each site's own favicon.png, next to the page) and the address search engines
    # should treat as the real one (the Vercel copy, not the GitHub Pages backup).
    head_links = '<link rel="icon" type="image/png" href="favicon.png">\n' + (f'<link rel="canonical" href="{SITE_URL}/{path}">\n' if path else "")
    rows = "\n".join(f"<p><b>{e(k)}:</b> {e(v)}</p>" for k, v in site["items"])
    return (
        "<!DOCTYPE html>\n"
        '<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f"<title>{e(site['name'])} privacy notice</title>\n{head_links}"
        f"<meta name=\"description\" content=\"What {e(site['name'])} collects, where it goes, who else is involved and how to delete it.\">\n<style>{STYLE}</style></head>\n<body>\n"
        f"<h1>{e(site['name'])} privacy notice — DRAFT</h1>\n"
        "<p class='note'>Draft for planning, last updated " + UPDATED + ". Have it reviewed before launch. "
        "In Canada, private-sector privacy law is PIPEDA; in Jamaica, the Data Protection Act, 2020.</p>\n"
        f"{rows}\n"
        f"<p><b>Contact:</b> {CONTACT}</p>\n"
        '<p>See also the <a href="../legal/terms.html">Terms of Service</a>.</p>\n'
        f'<p><a href="{site["back"]}">Back to {e(site["name"])}</a></p>\n'
        "</body></html>\n"
    )


def main():
    stale = []
    for rel, site in SITES.items():
        page = render(site, rel)
        # site/website/privacy.html needs ../../legal; site/privacy.html needs ../legal
        depth = rel.count("/")
        page = page.replace('href="../legal/terms.html"', f'href="{"../" * depth}legal/terms.html"')
        out = ROOT / rel
        if "--check" in sys.argv:
            if not out.exists() or out.read_text(encoding="utf-8") != page:
                stale.append(rel)
        else:
            out.write_text(page, encoding="utf-8")
            print(f"wrote {rel}")
    if stale:
        print("out of date: " + ", ".join(stale) + " (run python3 tools/build_privacy.py)")
        return 1
    if "--check" in sys.argv:
        print("privacy pages up to date")
    return 0


if __name__ == "__main__":
    sys.exit(main())
