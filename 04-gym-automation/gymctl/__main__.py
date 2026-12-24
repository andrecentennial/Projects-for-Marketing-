"""python -m gymctl list
python -m gymctl run varsity_game --sim
python -m gymctl add-operator "Jordan"     (asks for a PIN; only trained staff)
python -m gymctl log                       (who ran what, and how it ended)
python -m gymctl facts"""
from __future__ import annotations

import argparse
import getpass
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from . import facts
from .auth import Operators
from .controller import Controller, FireAlarm, SafetyStop
from .drivers import SimulatedDriver

HERE = Path(__file__).resolve().parent.parent
OPERATORS = HERE / "operators.local.json"
RUN_LOG = HERE / "runs.local.jsonl"


def log_run(entry: dict, path: Path = RUN_LOG):
    entry = {"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), **entry}
    with path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry) + "\n")


def main():
    p = argparse.ArgumentParser(description="Smart gym setup")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list", help="show presets")
    sub.add_parser("facts", help="why safe automation matters: sourced facts, pricing and FAQ")
    run = sub.add_parser("run", help="run a preset")
    run.add_argument("preset")
    run.add_argument("--sim", action="store_true", help="use the simulator (required until hardware is approved)")
    run.add_argument("--yes", action="store_true", help="simulator only: auto-confirm zones are clear")
    run.add_argument("--fire-drill", action="store_true", help="simulator only: sound the fire alarm part-way through")
    add = sub.add_parser("add-operator", help="add a trained operator (asks for a PIN)")
    add.add_argument("name")
    rm = sub.add_parser("remove-operator", help="remove an operator")
    rm.add_argument("name")
    sub.add_parser("log", help="show the run log")
    args = p.parse_args()

    if args.cmd == "add-operator":
        pin = getpass.getpass("New PIN (4-12 digits): ")
        if pin != getpass.getpass("Same PIN again: "):
            raise SystemExit("PINs didn't match.")
        try:
            Operators(OPERATORS).add(args.name, pin)
        except ValueError as e:
            raise SystemExit(str(e))
        print(f"Added {args.name}.")
        return
    if args.cmd == "remove-operator":
        Operators(OPERATORS).remove(args.name)
        print(f"Removed {args.name}.")
        return
    if args.cmd == "log":
        lines = RUN_LOG.read_text(encoding="utf-8").splitlines() if RUN_LOG.exists() else []
        for line in lines[-50:]:
            e = json.loads(line)
            print(f"{e['at']}  {e.get('operator', '-'):<12} {e['preset']:<20} {e['result']}")
        if not lines:
            print("No runs yet.")
        return

    if args.cmd == "facts":
        print(facts.render(facts.load()))
        return

    layout = json.loads((HERE / "gym_layout.json").read_text(encoding="utf-8"))
    presets = json.loads((HERE / "presets.json").read_text(encoding="utf-8"))

    if args.cmd == "list":
        for name, pr in presets.items():
            print(f"{name:<20} {pr['description']}")
        return

    if args.preset not in presets:
        p.error(f"unknown preset {args.preset!r}. Try: python -m gymctl list")
    if not args.sim:
        p.error("Hardware mode is disabled until the facility approves it. Use --sim.")

    operator = "-"
    ops = Operators(OPERATORS)
    if ops:
        operator = input("Operator name: ").strip().lower()
        try:
            if not ops.check(operator, getpass.getpass("PIN: ")):
                log_run({"operator": operator, "preset": args.preset, "result": "refused: wrong PIN"})
                raise SystemExit("Wrong name or PIN.")
        except PermissionError as e:
            raise SystemExit(str(e))
    elif not args.sim:
        p.error("Add a trained operator first: python -m gymctl add-operator NAME")

    driver = SimulatedDriver([d["id"] for d in layout["devices"]])
    if args.fire_drill:
        moves_seen = []
        real_start = driver.start_move

        def start_move(device_id, target, travel_seconds=30):
            moves_seen.append(device_id)
            if len(moves_seen) == 3:
                driver.fire_alarm = True
            real_start(device_id, target, travel_seconds)
        driver.start_move = start_move

    def confirm(move):
        if args.yes:
            return True
        return input(f"Is {move.zone} clear of people and in your view? [y/N] ").strip().lower() == "y"

    controller = Controller(layout, driver, confirm)
    try:
        controller.run_preset(presets[args.preset])
        log_run({"operator": operator, "preset": args.preset, "result": "done", "sim": args.sim})
    except FireAlarm as e:
        log_run({"operator": operator, "preset": args.preset, "result": f"fire alarm: {e}", "sim": args.sim})
        controller.raise_dividers_for_fire_alarm()
        raise SystemExit("Stopped for the fire alarm. Dividers are up.")
    except SafetyStop as e:
        log_run({"operator": operator, "preset": args.preset, "result": f"stopped: {e}", "sim": args.sim})
        raise SystemExit(f"Stopped safely: {e}")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
