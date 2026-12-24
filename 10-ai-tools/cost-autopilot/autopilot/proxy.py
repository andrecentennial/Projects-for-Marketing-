"""A drop-in proxy for the Claude Messages API.

    export ANTHROPIC_API_KEY=...
    python -m autopilot.proxy --config autopilot.json

Then point your app's base URL at http://127.0.0.1:8787 and add a header saying what kind
of request it is:  x-autopilot-task: extract-invoice

Open http://127.0.0.1:8787/ for savings so far. Your API key stays in the environment, and
prompts and answers are never written to disk.
"""
from __future__ import annotations

import argparse
import json
import os
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .checks import from_config
from .policy import Autopilot, OverBudget

UPSTREAM = "https://api.anthropic.com/v1/messages"


class Service:
    def __init__(self, config: dict, send=None, db: str = ":memory:"):
        self.pilot = Autopilot(usual=config["usual"], cheaper=config["cheaper"], target=config.get("target", 0.95),
                               trial_share=config.get("trial_share", 0.1), daily_budget=config.get("daily_budget"))
        self.checks = {task: from_config(rules) for task, rules in config.get("tasks", {}).items()}
        self.send = send or send_to_claude
        self.lock = threading.Lock()
        self.db = sqlite3.connect(db, check_same_thread=False)
        self.db.execute("CREATE TABLE IF NOT EXISTS calls (at REAL, task TEXT, model TEXT, why TEXT, ok INTEGER, cost REAL, usual_cost REAL)")
        for at, task, model, ok, cost in self.db.execute("SELECT at, task, model, ok, cost FROM calls ORDER BY at"):
            self.pilot.report(task, model, bool(ok), cost, _day(at))  # pick up where we left off

    def handle(self, body: dict, task: str) -> tuple[int, dict, dict]:
        """Returns (status, reply, extra headers)."""
        if task not in self.checks:
            # Without a check there's no way to know a cheaper answer is good, so don't guess.
            return self._pass_through(body, task)
        with self.lock:
            try:
                choice = self.pilot.choose(task)
            except OverBudget as stop:
                return 429, {"type": "error", "error": {"type": "rate_limit_error", "message": str(stop)}}, {}
        status, reply = self.send({**body, "model": choice.model})
        if status != 200:
            if not choice.fallback:
                return status, reply, {}
            status, reply = self.send({**body, "model": choice.fallback})  # a cheaper model's outage shouldn't reach the user
            if status == 200:
                self._log(task, choice.fallback, "stepped up", True, reply, None)
            return status, reply, {"x-autopilot-model": choice.fallback, "x-autopilot-why": "stepped up"}
        good = _finished(reply) and all(check(_text(reply)) for check in self.checks[task])
        self._log(task, choice.model, choice.why, good, reply, None if good else 0)
        if good or not choice.fallback:
            return 200, reply, {"x-autopilot-model": choice.model, "x-autopilot-why": choice.why}
        status, reply = self.send({**body, "model": choice.fallback})
        if status == 200:
            self._log(task, choice.fallback, "stepped up", all(check(_text(reply)) for check in self.checks[task]), reply, None)
        return status, reply, {"x-autopilot-model": choice.fallback, "x-autopilot-why": "stepped up"}

    def _pass_through(self, body: dict, task: str) -> tuple[int, dict, dict]:
        status, reply = self.send(body)
        return status, reply, {"x-autopilot-model": str(body.get("model")), "x-autopilot-why": "no checks set for this task"}

    def _log(self, task: str, model: str, why: str, ok: bool, reply: dict, usual_cost: float | None) -> None:
        usage = reply.get("usage", {})
        cost = self.pilot.prices.cost(model, usage)
        # An estimate: the same tokens at the usual model's price. Its answers may be longer or shorter.
        usual = self.pilot.prices.cost(self.pilot.usual, usage) if usual_cost is None else usual_cost
        now = time.time()
        with self.lock:
            self.db.execute("INSERT INTO calls VALUES (?, ?, ?, ?, ?, ?, ?)", (now, task, model, why, int(ok), cost, usual))
            self.db.commit()
            self.pilot.report(task, model, ok, cost, _day(now))

    def summary(self) -> dict:
        with self.lock:
            spent, usual, calls = self.db.execute("SELECT coalesce(sum(cost), 0), coalesce(sum(usual_cost), 0), count(*) FROM calls").fetchone()
            tasks = [{"task": t, "model": m, "standing": "usual" if m == self.pilot.usual else self.pilot.standing(t, m), "passed": round(r.passed, 1), "total": round(r.total, 1)}
                     for (t, m), r in sorted(self.pilot.records.items()) if r.total]
        return {"calls": calls, "spent": spent, "usual_estimate": usual, "saved": usual - spent, "tasks": tasks}


def _day(at: float) -> str:
    return time.strftime("%Y-%m-%d", time.localtime(at))


def _text(reply: dict) -> str:
    return "".join(part.get("text", "") for part in reply.get("content", []) if part.get("type") == "text")


def _finished(reply: dict) -> bool:
    return reply.get("stop_reason") != "max_tokens"


def send_to_claude(body: dict) -> tuple[int, dict]:
    request = urllib.request.Request(UPSTREAM, json.dumps(body).encode(), {
        "content-type": "application/json", "x-api-key": os.environ.get("ANTHROPIC_API_KEY", ""), "anthropic-version": "2023-06-01"})
    try:
        with urllib.request.urlopen(request, timeout=300) as reply:
            return reply.status, json.load(reply)
    except urllib.error.HTTPError as error:
        try:
            return error.code, json.load(error)
        except ValueError:
            return error.code, {"type": "error", "error": {"type": "api_error", "message": "The API sent an unreadable error."}}
    except (urllib.error.URLError, TimeoutError) as error:
        return 502, {"type": "error", "error": {"type": "api_error", "message": f"Couldn't reach the API: {error}"}}


def make_handler(service: Service):
    class Handler(BaseHTTPRequestHandler):
        def _reply(self, status: int, body: bytes, kind: str = "application/json", extra: dict | None = None) -> None:
            self.send_response(status)
            for name, value in {"Content-Type": kind, "Content-Length": str(len(body)), **(extra or {})}.items():
                self.send_header(name, value)
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:
            if self.path == "/api/summary":
                return self._reply(200, json.dumps(service.summary()).encode())
            if self.path == "/":
                return self._reply(200, _page(service.summary()).encode(), "text/html; charset=utf-8")
            self._reply(404, b"{}")

        def do_POST(self) -> None:
            if self.path != "/v1/messages":
                return self._reply(404, b"{}")
            try:
                body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
                assert isinstance(body, dict)
            except (ValueError, AssertionError):
                return self._reply(400, b'{"type":"error","error":{"type":"invalid_request_error","message":"The request body must be JSON."}}')
            if body.get("stream"):
                return self._reply(400, b'{"type":"error","error":{"type":"invalid_request_error","message":"Autopilot has to check the whole answer first, so it can\'t stream. Send stream: false, or call the API directly."}}')
            status, reply, extra = service.handle(body, self.headers.get("x-autopilot-task", ""))
            self._reply(status, json.dumps(reply).encode(), extra=extra)

        def log_message(self, *args) -> None:
            pass

    return Handler


def _page(s: dict) -> str:
    from html import escape
    rows = "".join(f"<tr><td>{escape(t['task'])}<td>{escape(t['model'])}<td>{t['standing']}<td>{t['passed']:g} of {t['total']:g}" for t in s["tasks"]) or "<tr><td colspan=4>No requests yet."
    return f"""<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width"><title>Cost autopilot</title>
<style>body{{font:17px/1.5 system-ui;max-width:760px;margin:auto;padding:24px;color:#10231c}}h1{{font-size:44px;margin:0}}td,th{{text-align:left;padding:8px 14px 8px 0;border-bottom:1px solid #ccc}}</style>
<h1>${s['saved']:.2f} saved</h1><p>Spent ${s['spent']:.2f} on {s['calls']} calls. The same tokens on your usual model would have cost about ${s['usual_estimate']:.2f}.</p>
<table><tr><th>Task<th>Model<th>Standing<th>Passed{rows}</table>"""


def main() -> None:
    parser = argparse.ArgumentParser(description="Cost autopilot proxy for the Claude Messages API")
    parser.add_argument("--config", default="autopilot.json", help="settings file")
    parser.add_argument("--port", type=int, default=8787, help="port on this computer")
    parser.add_argument("--db", default="autopilot.db", help="where to keep results (costs and pass rates only)")
    args = parser.parse_args()
    if not os.environ.get("ANTHROPIC_API_KEY"):
        sys.exit("Set ANTHROPIC_API_KEY first.")
    service = Service(json.loads(Path(args.config).read_text(encoding="utf-8")), db=args.db)
    print(f"Autopilot is running at http://127.0.0.1:{args.port}")
    ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(service)).serve_forever()  # this computer only: it spends your money


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # Windows would otherwise garble quotes and symbols
        stream.reconfigure(encoding="utf-8")
    main()
