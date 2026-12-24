import json
import random
import threading
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

from autopilot import Autopilot, PriceList
from autopilot.checks import json_with, no_refusal, one_of
from autopilot.policy import OverBudget, pass_rate_range
from autopilot.proxy import Service, make_handler
from autopilot.simulate import HAIKU, OPUS, SONNET, run

CONFIG = {"usual": OPUS, "cheaper": [HAIKU], "target": 0.9, "trial_share": 1.0, "tasks": {"sort": {"one_of": ["bug", "billing"]}}}


def reply(text, stop="end_turn"):
    return {"content": [{"type": "text", "text": text}], "stop_reason": stop, "usage": {"input_tokens": 1000, "output_tokens": 100}}


class Prices(unittest.TestCase):
    def test_adds_up_every_kind_of_token(self):
        usage = {"input_tokens": 1_000_000, "output_tokens": 100_000, "cache_read_input_tokens": 1_000_000, "cache_creation_input_tokens": 0}
        self.assertAlmostEqual(PriceList().cost(OPUS, usage), 4 + 2 + 0.20)

    def test_haiku_costs_more_for_long_prompts(self):
        prices = PriceList()
        self.assertAlmostEqual(prices.cost(HAIKU, {"input_tokens": 100_000}), 0.01)
        self.assertAlmostEqual(prices.cost(HAIKU, {"input_tokens": 200_000}), 0.10)


class Policy(unittest.TestCase):
    def pilot(self, **options):
        return Autopilot(OPUS, [HAIKU, SONNET], rng=random.Random(1), **options)

    def test_starts_with_the_usual_model(self):
        picks = [self.pilot(trial_share=0).choose("x").model for _ in range(20)]
        self.assertEqual(set(picks), {OPUS})

    def test_a_good_cheap_model_is_proven_and_used(self):
        pilot = self.pilot(trial_share=0)
        for _ in range(200):
            pilot.report("x", HAIKU, True, 0.001)
        self.assertEqual(pilot.choose("x").model, HAIKU)
        self.assertEqual(pilot.choose("another task").model, OPUS)  # trust doesn't carry over

    def test_a_poor_one_is_ruled_out_then_looked_at_again(self):
        pilot = self.pilot(trial_share=0, retry_after=10)
        for i in range(100):
            pilot.report("x", HAIKU, i % 2 == 0, 0.001)
        self.assertEqual(pilot.standing("x", HAIKU), "ruled out")
        for _ in range(10):
            pilot.choose("x")
        self.assertEqual(pilot.standing("x", HAIKU), "on trial")

    def test_notices_when_a_proven_model_gets_worse(self):
        pilot = self.pilot(memory=100)
        for _ in range(300):
            pilot.report("x", HAIKU, True, 0.001)
        for i in range(120):
            pilot.report("x", HAIKU, i % 2 == 0, 0.001)
        self.assertNotEqual(pilot.standing("x", HAIKU), "proven")

    def test_budget_stops_spending_and_resets_next_day(self):
        pilot = self.pilot(daily_budget=1.0)
        pilot.report("x", OPUS, True, 1.2, "2026-12-23")
        with self.assertRaises(OverBudget):
            pilot.choose("x")
        pilot.report("x", OPUS, True, 0.1, "2026-12-24")
        pilot.choose("x")

    def test_range_narrows_with_more_results(self):
        a, b = pass_rate_range(9, 10), pass_rate_range(900, 1000)
        self.assertGreater(a[1] - a[0], b[1] - b[0])


class Checks(unittest.TestCase):
    def test_checks(self):
        self.assertTrue(json_with("total")('```json\n{"total": 4}\n```'))
        self.assertFalse(json_with("total")('{"total": null}'))
        self.assertTrue(one_of("Bug")("bug."))
        self.assertFalse(no_refusal("I’m sorry, I can’t do that."))


class Proxy(unittest.TestCase):
    def test_a_failed_check_steps_up_so_the_user_never_sees_it(self):
        service = Service(CONFIG, send=lambda b: (200, reply("no idea" if b["model"] == HAIKU else "bug")))
        status, answer, headers = service.handle({"model": OPUS}, "sort")
        self.assertEqual((status, answer["content"][0]["text"], headers["x-autopilot-model"]), (200, "bug", OPUS))
        summary = service.summary()
        self.assertEqual(summary["calls"], 2)
        self.assertLess(summary["saved"], 0)  # a wasted trial is counted as a cost, not hidden

    def test_an_outage_or_cut_off_answer_steps_up(self):
        for bad in ((529, {"type": "error"}), (200, reply("bug", "max_tokens"))):
            service = Service(CONFIG, send=lambda b, bad=bad: bad if b["model"] == HAIKU else (200, reply("bug")))
            self.assertEqual(service.handle({}, "sort")[2]["x-autopilot-model"], OPUS)

    def test_tasks_without_checks_are_left_alone(self):
        sent = []
        Service(CONFIG, send=lambda b: sent.append(b["model"]) or (200, reply("hi"))).handle({"model": SONNET}, "mystery")
        self.assertEqual(sent, [SONNET])

    def test_over_http(self):
        service = Service(CONFIG, send=lambda b: (200, reply("bug")))
        server = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(service))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_address[1]}"
        request = urllib.request.Request(base + "/v1/messages", b'{"model": "x"}', {"x-autopilot-task": "sort"})
        with urllib.request.urlopen(request) as answer:
            self.assertEqual(answer.headers["x-autopilot-model"], HAIKU)
        with urllib.request.urlopen(base + "/") as page:
            self.assertIn(b"saved", page.read())
        with self.assertRaises(urllib.error.HTTPError) as caught:
            urllib.request.urlopen(base + "/v1/messages", b"not json")
        self.assertEqual(caught.exception.code, 400)
        caught.exception.close()
        server.shutdown()
        server.server_close()


class Simulation(unittest.TestCase):
    def test_saves_money_without_giving_up_quality(self):
        opus, auto = run(OPUS, 6000), run("autopilot", 6000)
        self.assertLess(auto["cost"], opus["cost"] * 0.6)
        self.assertGreater(auto["good"], opus["good"] - 0.01)

    def test_example_settings_load(self):
        with open("autopilot.example.json", encoding="utf-8") as f:
            Service(json.load(f), send=lambda b: (200, reply("x")))


if __name__ == "__main__":
    unittest.main()
