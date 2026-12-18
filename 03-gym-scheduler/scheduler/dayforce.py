"""Read shifts from Dayforce.

Two ways in:
1. CSV export (works today, no special access): a manager exports the weekly
   schedule from Dayforce → load_csv().
2. REST API (needs credentials from your employer's Dayforce admin or the
   Dayforce Developer & Tech Partner Program) → fetch_schedules().
"""
from __future__ import annotations

import csv
import json
import os
import urllib.parse
import urllib.request
from datetime import date, datetime
from pathlib import Path

from .models import Shift

# Dayforce exports vary by company setup, so accept common header spellings.
COLUMN_ALIASES = {
    "name": ["Employee Name", "Employee", "Name", "DisplayName"],
    "employee_id": ["Employee XRefCode", "XRefCode", "Employee Number", "EmployeeId"],
    "date": ["Date", "Shift Date", "BusinessDate"],
    "start": ["Start", "Start Time", "TimeStart"],
    "end": ["End", "End Time", "TimeEnd"],
    "role": ["Department", "Role", "Position", "Job"],
}


def _pick(row: dict, field: str) -> str:
    for alias in COLUMN_ALIASES[field]:
        if alias in row and row[alias].strip():
            return row[alias].strip()
    raise KeyError(f"CSV is missing a column for '{field}' (tried {COLUMN_ALIASES[field]})")


def load_csv(path: str | Path) -> list[Shift]:
    shifts = []
    with open(path, newline="", encoding="utf-8-sig") as f:
        for line_no, row in enumerate(csv.DictReader(f), start=2):
            try:
                day = _pick(row, "date")
                start = datetime.fromisoformat(f"{day}T{_pick(row, 'start')}")
                end = datetime.fromisoformat(f"{day}T{_pick(row, 'end')}")
            except (KeyError, ValueError) as err:
                raise ValueError(f"{path} line {line_no}: {err}") from err
            if end <= start:
                raise ValueError(f"{path} line {line_no}: shift ends before it starts (overnight shifts not supported yet)")
            shifts.append(Shift(_pick(row, "name"), _pick(row, "employee_id"), start, end, _pick(row, "role")))
    return shifts


def fetch_schedules(start: date, end: date) -> list[dict]:
    """Raw call to Dayforce's GET EmployeeSchedules endpoint.

    Set DAYFORCE_CLIENT (your company's Dayforce namespace) and DAYFORCE_TOKEN in
    a .env file. Map the returned JSON into Shift objects once you can see a real
    response — field names depend on your company's configuration.
    """
    client, token = os.environ["DAYFORCE_CLIENT"], os.environ["DAYFORCE_TOKEN"]
    query = urllib.parse.urlencode({
        "filterScheduleStartDate": start.isoformat(),
        "filterScheduleEndDate": end.isoformat(),
    })
    url = f"https://www.dayforcehcm.com/api/{client}/V1/EmployeeSchedules?{query}"
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp).get("Data", [])
