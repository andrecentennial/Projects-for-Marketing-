# 03 — Gym Staff Scheduler

🌐 **Website:** [`website/index.html`](website/index.html) · live at https://andrecentennial.github.io/Projects-for-Marketing-/03-gym-scheduler/website/ once GitHub Pages is on

Turns a Dayforce schedule into a clear weekly view with **every break placed so no area is ever left uncovered** — and tells the manager exactly where extra coverage is needed.

```
=== Tuesday December 22 ===
Name              Area           Shift         Breaks
Jordan Reid       Front Desk     06:00-14:00  meal 08:30-09:00, rest 11:30-11:45
Aisha Bello       Front Desk     06:00-11:00  meal 08:00-08:30
...
⚠️  Needs attention:
  - Tue Dec 22 11:30: Front Desk drops below 1 on floor during Jordan Reid's rest break — add coverage
```

## How it works
1. **Read shifts** from a Dayforce CSV export (`scheduler/dayforce.py`). Column names are flexible because every company's export looks a little different. A REST API stub is included for when you get API access.
2. **Work out who's owed what** (`scheduler/models.py`). Defaults follow Ontario's ESA (30-minute meal so nobody works over 5 hours straight) plus a 15-minute rest on 7+ hour shifts. Change these to match your workplace policy.
3. **Stagger breaks** (`scheduler/breaks.py`). Tries every 15-minute slot, picks the one that keeps the most people on the floor and overlaps the fewest coworkers' breaks. If coverage is impossible, the break is still given (it's the law) and flagged.

## Run it
```bash
cd 03-gym-scheduler
python -m scheduler sample_data/dayforce_export_sample.csv --min-coverage 1 --out breaks.csv
python -m unittest discover -s tests -t .
```

## Privacy
The sample file uses made-up names. **Never commit a real Dayforce export** — it's your coworkers' personal data. Keep real files outside the repo (or in a folder listed in `.gitignore`) and get your manager's OK first.

## I'll fill in once I've discussed it more
- [ ] Exact columns in our Dayforce export
- [ ] Our real break policy (lengths, windows)
- [ ] Minimum people per area by time of day (e.g. 2 on the floor 5-8 pm)
- [ ] Output format managers want (printable PDF? posted to Teams?)

## Next steps
- [ ] Per-area, per-hour minimum coverage
- [ ] Overnight shifts
- [ ] Simple web page view (Flask) with a week grid
- [ ] Live Dayforce API sync once credentials are approved
