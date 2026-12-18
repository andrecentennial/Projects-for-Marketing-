# 04 — Smart Gym Setup

🌐 **Website:** [`website/index.html`](website/index.html) · live at https://andrecentennial.github.io/Projects-for-Marketing-/04-gym-automation/website/ once GitHub Pages is on

One tap sets up a school gym for whatever is happening next: a varsity game, a three-court rental, an assembly, or end-of-day close-up. The software works out which dividers, basketball nets and curtains need to move, then moves them **one at a time** so the electrical system is never overloaded.

```
$ python -m gymctl run three_court_rental --sim
6 move(s) needed
Is A clear of people and in your view? [y/N] y
[1/6] Court A north basket → down
...
[6/6] Divider between B and C → down
✅ Gym is set
```

## Courts
```
┌──────────┬──────────┬──────────┐
│ Court A  │ Court B  │ Court C  │
│ BB-A-N   │ BB-B-N   │ BB-C-N   │   B = main court (varsity)
│          │          │          │
│ BB-A-S   │ BB-B-S   │ BB-C-S   │
└──────────┴──────────┴──────────┘
         DIV-AB     DIV-BC
```
Edit `gym_layout.json` to match the real gym and `presets.json` to add events.

## Safety design (non-negotiable)

Motorized gym equipment can seriously hurt people. Divider curtains and backstops have injured people when they moved unexpectedly. This project is built around that:

| Rule | How the code does it |
|---|---|
| One motor at a time | Sequencer waits for each move to finish; the simulator refuses two at once |
| A person watches every move | `confirm_clear()` asks the operator to confirm each zone is empty **and in view** before it moves |
| Clear the air before lowering | All "up" moves run first, then "down"; baskets come down before dividers |
| Stop on anything unexpected | E-stop, fault, or a move taking 1.5× too long → stop everything and report |
| Don't move what's already in place | Only changed devices move |
| Never bypass the hardware | The real driver must talk to the manufacturer's controller (e.g. Draper Smart Gym), never wire around limit switches, brakes, safety locks or key switches |

**Hardware mode is disabled in code.** It stays that way until the school's facilities manager, the equipment manufacturer and a licensed electrician sign off.

## Run it
```bash
cd 04-gym-automation
python -m gymctl list
python -m gymctl run varsity_game --sim
python -m unittest discover -s tests -t .
```

## Next steps
- [ ] Tablet web UI (big preset buttons, live status of each device, a huge STOP button)
- [ ] Schedule presets from the rental booking calendar
- [ ] Log every run (who, when, what moved) for the facilities team
- [ ] Meet facilities + manufacturer to pick the integration method
