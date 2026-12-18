import json
import unittest
from pathlib import Path

from gymctl import Controller, SafetyStop, SimulatedDriver, plan_moves

ROOT = Path(__file__).resolve().parent.parent
LAYOUT = json.loads((ROOT / "gym_layout.json").read_text())
PRESETS = json.loads((ROOT / "presets.json").read_text())
IDS = [d["id"] for d in LAYOUT["devices"]]
KIND = {d["id"]: d["kind"] for d in LAYOUT["devices"]}


def controller(driver, confirm=lambda m: True):
    return Controller(LAYOUT, driver, confirm, on_event=lambda _: None, poll_seconds=0.001)


class PlanTests(unittest.TestCase):
    def test_only_changes_what_needs_changing(self):
        start = {d: "up" for d in IDS}
        moves = plan_moves(LAYOUT, PRESETS["varsity_game"], start)
        self.assertEqual({m.device_id for m in moves}, {"BB-B-N", "BB-B-S", "CUR-STAGE"})

    def test_ups_before_downs_and_baskets_before_dividers_coming_down(self):
        start = {d: "up" for d in IDS}
        start.update({"BB-B-N": "down", "BB-B-S": "down"})  # coming from a varsity game
        moves = plan_moves(LAYOUT, PRESETS["three_court_rental"], start)
        targets = [m.target for m in moves]
        self.assertEqual(targets, sorted(targets, key=lambda t: t != "up"), "all ups must come first")
        downs = [KIND[m.device_id] for m in moves if m.target == "down"]
        self.assertLess(max(i for i, k in enumerate(downs) if k == "backstop"), downs.index("divider"))

    def test_rejects_unknown_device(self):
        with self.assertRaises(ValueError):
            plan_moves(LAYOUT, {"targets": {"NOPE": "up"}}, {})


class RunTests(unittest.TestCase):
    def test_runs_one_motor_at_a_time(self):
        # SimulatedDriver raises if two motors run at once
        d = SimulatedDriver(IDS, speedup=1000)
        controller(d).run_preset(PRESETS["three_court_rental"])
        for dev, target in PRESETS["three_court_rental"]["targets"].items():
            self.assertEqual(d.position(dev), target)

    def test_stops_if_operator_does_not_confirm(self):
        d = SimulatedDriver(IDS, speedup=1000)
        with self.assertRaises(SafetyStop):
            controller(d, confirm=lambda m: False).run_preset(PRESETS["varsity_game"])
        self.assertEqual(d.log, ["STOP ALL"])  # nothing moved

    def test_emergency_stop(self):
        d = SimulatedDriver(IDS, speedup=1000)
        d.estop = True
        with self.assertRaises(SafetyStop):
            controller(d).run_preset(PRESETS["varsity_game"])

    def test_fault_aborts_remaining_moves(self):
        d = SimulatedDriver(IDS, speedup=1000, fail={"BB-A-N"})
        with self.assertRaises(SafetyStop):
            controller(d).run_preset(PRESETS["three_court_rental"])
        self.assertNotIn("DIV-AB -> down", d.log, "divider must not move after a basket faults")

    def test_refuses_to_start_if_something_is_already_moving(self):
        d = SimulatedDriver(IDS, speedup=0.001)
        d.start_move("DIV-AB", "down", 30)
        with self.assertRaises(SafetyStop):
            controller(d).run_preset(PRESETS["close_up"])


if __name__ == "__main__":
    unittest.main()
