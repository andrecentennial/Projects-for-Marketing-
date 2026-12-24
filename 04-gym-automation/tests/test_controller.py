import json
import unittest
from pathlib import Path

from gymctl import Controller, SafetyStop, SimulatedDriver, plan_moves

ROOT = Path(__file__).resolve().parent.parent
LAYOUT = json.loads((ROOT / "gym_layout.json").read_text(encoding="utf-8"))
PRESETS = json.loads((ROOT / "presets.json").read_text(encoding="utf-8"))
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


class SafetyFeatureTests(unittest.TestCase):
    def test_hold_to_run_stops_when_operator_lets_go(self):
        from gymctl.controller import SafetyStop as Stop
        d = SimulatedDriver(IDS, speedup=5)
        held = {"on": True}
        polls = {"n": 0}

        def hold():
            polls["n"] += 1
            if polls["n"] > 3:
                held["on"] = False
            return held["on"]
        c = Controller(LAYOUT, d, lambda m: True, on_event=lambda _: None, poll_seconds=0.001, hold=hold)
        with self.assertRaises(Stop) as e:
            c.run_preset(PRESETS["three_court_rental"])
        self.assertIn("let go", str(e.exception))
        self.assertEqual(d.log[-1], "STOP ALL")

    def test_hold_not_pressed_means_nothing_starts(self):
        d = SimulatedDriver(IDS)
        c = Controller(LAYOUT, d, lambda m: True, on_event=lambda _: None, hold=lambda: False)
        with self.assertRaises(SafetyStop):
            c.run_preset(PRESETS["three_court_rental"])
        self.assertNotIn("->", " ".join(d.log))

    def test_fire_alarm_during_run_stops_then_raises_every_divider(self):
        from gymctl.controller import FireAlarm
        d = SimulatedDriver(IDS)
        c = controller(d)
        c.run_preset(PRESETS["three_court_rental"])          # dividers now down
        self.assertEqual(d.position("DIV-AB"), "down")
        d.fire_alarm = True
        with self.assertRaises(FireAlarm):
            c.run_preset(PRESETS["assembly"])                # refused while the alarm sounds
        moves = c.raise_dividers_for_fire_alarm()
        self.assertEqual({m.device_id for m in moves}, {"DIV-AB", "DIV-BC"})
        self.assertEqual((d.position("DIV-AB"), d.position("DIV-BC")), ("up", "up"))
        self.assertEqual(d.position("BB-A-N"), "down")       # nothing else moves

    def test_fire_alarm_mid_move(self):
        from gymctl.controller import FireAlarm
        d = SimulatedDriver(IDS, speedup=5)
        c = controller(d)
        n = {"polls": 0}
        real = d.position

        def position(dev):
            n["polls"] += 1
            if n["polls"] == 30:
                d.fire_alarm = True
            return real(dev)
        d.position = position
        with self.assertRaises(FireAlarm):
            c.run_preset(PRESETS["three_court_rental"])


class OperatorPinTests(unittest.TestCase):
    def setUp(self):
        import tempfile
        self.dir = tempfile.TemporaryDirectory()
        self.path = Path(self.dir.name) / "operators.local.json"

    def tearDown(self):
        self.dir.cleanup()

    def test_pin_is_hashed_and_checked(self):
        from gymctl.auth import Operators
        ops = Operators(self.path)
        ops.add("Jordan", "4826")
        self.assertNotIn("4826", self.path.read_text(encoding="utf-8"))
        self.assertTrue(Operators(self.path).check("jordan", "4826"))
        self.assertFalse(Operators(self.path).check("jordan", "4827"))
        self.assertFalse(Operators(self.path).check("nobody", "4826"))

    def test_weak_pins_refused(self):
        from gymctl.auth import Operators
        for bad in ["123", "1111", "1234", "abcd", "9876"]:
            with self.assertRaises(ValueError):
                Operators(self.path).add("x", bad)

    def test_three_wrong_pins_lock_for_five_minutes(self):
        from gymctl.auth import Operators
        now = {"t": 1000.0}
        ops = Operators(self.path, clock=lambda: now["t"])
        ops.add("sam", "5072")
        for _ in range(3):
            self.assertFalse(ops.check("sam", "0000"))
        with self.assertRaises(PermissionError):
            ops.check("sam", "5072")                         # even the right PIN waits
        now["t"] += 301
        self.assertTrue(ops.check("sam", "5072"))
