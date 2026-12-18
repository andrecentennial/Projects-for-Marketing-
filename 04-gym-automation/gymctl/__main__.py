"""python -m gymctl list
python -m gymctl run varsity_game --sim
python -m gymctl facts"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from . import facts
from .controller import Controller, SafetyStop
from .drivers import SimulatedDriver

HERE = Path(__file__).resolve().parent.parent


def main():
    p = argparse.ArgumentParser(description="Smart gym setup")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list", help="show presets")
    sub.add_parser("facts", help="why safe automation matters: sourced facts, pricing and FAQ")
    run = sub.add_parser("run", help="run a preset")
    run.add_argument("preset")
    run.add_argument("--sim", action="store_true", help="use the simulator (required until hardware is approved)")
    run.add_argument("--yes", action="store_true", help="simulator only: auto-confirm zones are clear")
    args = p.parse_args()

    if args.cmd == "facts":
        print(facts.render(facts.load()))
        return

    layout = json.loads((HERE / "gym_layout.json").read_text())
    presets = json.loads((HERE / "presets.json").read_text())

    if args.cmd == "list":
        for name, pr in presets.items():
            print(f"{name:<20} {pr['description']}")
        return

    if args.preset not in presets:
        p.error(f"unknown preset {args.preset!r}. Try: python -m gymctl list")
    if not args.sim:
        p.error("Hardware mode is disabled until the facility approves it. Use --sim.")

    driver = SimulatedDriver([d["id"] for d in layout["devices"]])

    def confirm(move):
        if args.yes:
            return True
        return input(f"Is {move.zone} clear of people and in your view? [y/N] ").strip().lower() == "y"

    try:
        Controller(layout, driver, confirm).run_preset(presets[args.preset])
    except SafetyStop as e:
        raise SystemExit(f"Stopped safely: {e}")


if __name__ == "__main__":
    main()
