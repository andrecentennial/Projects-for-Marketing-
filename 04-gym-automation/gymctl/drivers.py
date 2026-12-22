"""Hardware drivers.

The controller only talks to a driver through these methods, so the same
sequencing logic runs against the simulator today and real hardware later.

IMPORTANT: a real driver should send commands to the manufacturer's own control
system (e.g. a Draper Smart Gym controller or a certified relay panel installed
by a licensed electrician). It must never bypass the equipment's limit switches,
brakes, key switches, or safety locks.
"""
from __future__ import annotations

import time
from typing import Protocol


class Driver(Protocol):
    def position(self, device_id: str) -> str: ...        # "up" | "down" | "moving" | "fault"
    def start_move(self, device_id: str, target: str) -> None: ...
    def stop_all(self) -> None: ...
    def estop_active(self) -> bool: ...
    def fire_alarm_active(self) -> bool: ...                # from the fire panel's dry contact


class SimulatedDriver:
    """Fake gym for testing and demos. Every device starts 'up' (stored)."""

    def __init__(self, device_ids, speedup: float = 50.0, fail: set[str] | None = None):
        self.state = {d: "up" for d in device_ids}
        self.speedup = speedup
        self.fail = fail or set()
        self.estop = False
        self.fire_alarm = False
        self.log: list[str] = []
        self._moving: dict[str, tuple[str, float]] = {}

    def position(self, device_id):
        if device_id in self._moving:
            target, done_at = self._moving[device_id]
            if time.monotonic() >= done_at:
                del self._moving[device_id]
                self.state[device_id] = "fault" if device_id in self.fail else target
        return "moving" if device_id in self._moving else self.state[device_id]

    def start_move(self, device_id, target, travel_seconds: float = 30):
        if self._moving:
            raise RuntimeError("Simulator: two motors running at once (controller bug)")
        self.log.append(f"{device_id} -> {target}")
        self._moving[device_id] = (target, time.monotonic() + travel_seconds / self.speedup)

    def stop_all(self):
        for d in list(self._moving):
            self.state[d] = "stopped"
        self._moving.clear()
        self.log.append("STOP ALL")

    def estop_active(self):
        return self.estop

    def fire_alarm_active(self):
        return self.fire_alarm


class ManufacturerDriver:
    """Placeholder for the real thing. Fill in once the facilities manager and the
    equipment manufacturer confirm the integration method (network API, BACnet,
    or dry-contact inputs on their controller)."""

    def __init__(self, *_, **__):
        raise NotImplementedError("Connect through the manufacturer's controller — see README safety section.")
