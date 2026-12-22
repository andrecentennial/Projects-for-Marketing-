"""Sequencer: turns a preset into an ordered list of moves and runs them
ONE AT A TIME, so the electrical system is never overloaded and an operator can
watch each piece of equipment move."""
from __future__ import annotations

import time
from dataclasses import dataclass
from typing import Callable

KIND_ORDER = {"backstop": 0, "curtain": 1, "divider": 2}


class SafetyStop(Exception):
    """Raised whenever a move is refused or aborted. Everything is stopped first."""


class FireAlarm(SafetyStop):
    """The building's fire alarm is sounding. The preset is abandoned and dividers go up."""


@dataclass(frozen=True)
class Move:
    device_id: str
    label: str
    zone: str
    target: str
    travel_seconds: float


def plan_moves(layout: dict, preset: dict, current: dict[str, str]) -> list[Move]:
    """Only move what needs to change.

    Order matters for safety:
      1. Everything going UP first (clears the air space).
      2. Then everything coming DOWN, baskets before dividers so a divider
         never comes down next to a basket that is still swinging.
    """
    devices = {d["id"]: d for d in layout["devices"]}
    unknown = set(preset["targets"]) - set(devices)
    if unknown:
        raise ValueError(f"Preset uses devices not in the layout: {sorted(unknown)}")

    moves = []
    for device_id, target in preset["targets"].items():
        if target not in ("up", "down"):
            raise ValueError(f"{device_id}: target must be 'up' or 'down', got {target!r}")
        if current.get(device_id) != target:
            d = devices[device_id]
            moves.append(Move(device_id, d["label"], d["zone"], target, d["travel_seconds"]))

    ups = sorted((m for m in moves if m.target == "up"), key=lambda m: (-KIND_ORDER[_kind(devices, m)], m.device_id))
    downs = sorted((m for m in moves if m.target == "down"), key=lambda m: (KIND_ORDER[_kind(devices, m)], m.device_id))
    return ups + downs


def _kind(devices, move):
    return devices[move.device_id]["kind"]


class Controller:
    def __init__(self, layout: dict, driver, confirm_clear: Callable[[Move], bool],
                 on_event: Callable[[str], None] = print, poll_seconds: float = 0.01,
                 timeout_factor: float = 1.5, hold: Callable[[], bool] | None = None):
        self.layout = layout
        self.driver = driver
        self.confirm_clear = confirm_clear  # operator confirms the zone is empty and in view
        self.on_event = on_event
        self.poll = poll_seconds
        self.timeout_factor = timeout_factor
        # Hold-to-run ("dead man's switch"): when given, equipment only moves while this
        # returns True, i.e. while the operator keeps the button pressed. Let go and it stops.
        self.hold = hold

    def current_positions(self) -> dict[str, str]:
        return {d["id"]: self.driver.position(d["id"]) for d in self.layout["devices"]}

    def run_preset(self, preset: dict) -> list[Move]:
        if self._fire_alarm():
            raise FireAlarm("Fire alarm is sounding: presets are locked until it is reset.")
        current = self.current_positions()
        busy = [d for d, p in current.items() if p in ("moving", "fault")]
        if busy:
            raise SafetyStop(f"Can't start: {busy} moving or in fault. Check equipment.")

        moves = plan_moves(self.layout, preset, current)
        self.on_event(f"{len(moves)} move(s) needed")
        for i, move in enumerate(moves, 1):
            self._check_estop()
            if not self.confirm_clear(move):
                self._abort(f"Operator did not confirm {move.zone} is clear — stopped before {move.label}")
            self.on_event(f"[{i}/{len(moves)}] {move.label} → {move.target}")
            self._move_and_wait(move)
        self.on_event("✅ Gym is set")
        return moves

    def raise_dividers_for_fire_alarm(self) -> list[Move]:
        """Fire alarm: stop everything, then raise every divider one at a time so exit
        routes across the gym are open. Raising moves equipment away from people, so no
        zone check or hold is needed; the emergency stop still works."""
        self.driver.stop_all()
        self.on_event("🔥 Fire alarm: stopping and raising dividers to clear exit routes")
        devices = [d for d in self.layout["devices"] if d["kind"] == "divider"]
        moves = [Move(d["id"], d["label"], d["zone"], "up", d["travel_seconds"])
                 for d in devices if self.driver.position(d["id"]) != "up"]
        for move in moves:
            self._check_estop()
            self.on_event(f"{move.label} → up")
            self._move_and_wait(move, emergency=True)
        self.on_event("✅ Dividers are up. Leave the building.")
        return moves

    def _fire_alarm(self) -> bool:
        check = getattr(self.driver, "fire_alarm_active", None)
        return bool(check and check())

    def _move_and_wait(self, move: Move, emergency: bool = False):
        if not emergency and self.hold and not self.hold():
            self._abort(f"Hold the move button to run {move.label}")
        self.driver.start_move(move.device_id, move.target, move.travel_seconds)
        deadline = time.monotonic() + move.travel_seconds * self.timeout_factor / getattr(self.driver, "speedup", 1)
        while True:
            self._check_estop()
            if not emergency and self._fire_alarm():
                self.driver.stop_all()
                self.on_event("🔥 Fire alarm during a move")
                raise FireAlarm("Fire alarm sounded during a move")
            if not emergency and self.hold and not self.hold():
                self._abort(f"Operator let go: {move.label} stopped where it was")
            pos = self.driver.position(move.device_id)
            if pos == move.target:
                return
            if pos == "fault":
                self._abort(f"{move.label} reported a fault")
            if time.monotonic() > deadline:
                self._abort(f"{move.label} took too long — possible jam")
            time.sleep(self.poll)

    def _check_estop(self):
        if self.driver.estop_active():
            self._abort("Emergency stop pressed")

    def _abort(self, reason: str):
        self.driver.stop_all()
        self.on_event(f"🛑 {reason}")
        raise SafetyStop(reason)
