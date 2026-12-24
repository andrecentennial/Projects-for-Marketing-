import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from forensics import Recorder, investigate
from forensics.example import MESSAGES, assistant, score
from forensics.investigate import patterns

HERE = Path(__file__).resolve().parent.parent


class Attribution(unittest.TestCase):
    def test_finds_every_planted_fault(self):
        right, total, rows = score()
        self.assertEqual(right, total, [r for r in rows if not r[2]])

    def test_healthy_runs_have_no_cause(self):
        for message in MESSAGES:
            self.assertIsNone(investigate(assistant(message)).cause)

    def test_blames_the_cause_and_not_where_it_showed(self):
        verdict = investigate(assistant(MESSAGES[0], "order service is down"))
        self.assertEqual(verdict.cause.step, "get_order#1")
        self.assertEqual(verdict.path, ["get_order#1", "decide#1", "write_reply#1"])
        self.assertTrue(any(f.step == "decide#1" for f in verdict.findings))

    def test_a_failure_that_was_retried_successfully_is_harmless(self):
        verdict = investigate(assistant(MESSAGES[0], "search fails, then works"))
        self.assertIn("find_policy#1", [f.step for f in verdict.harmless])

    def test_patterns_count_shared_causes(self):
        top = patterns([assistant(m, "search finds nothing") for m in MESSAGES] + [assistant(MESSAGES[0], "price is made up")])[0]
        self.assertEqual((top["step"], top["count"]), ("find_policy", 3))


class Recording(unittest.TestCase):
    def test_replay_with_the_step_corrected_gives_the_right_answer(self):
        healthy = assistant(MESSAGES[0])
        order = next(s["output"] for s in healthy["steps"] if s["name"] == "get_order")
        fixed = assistant(MESSAGES[0], "order service is down", {"get_order": order})
        self.assertEqual(fixed["output"], healthy["output"])

    def test_crashes_and_retries_are_kept(self):
        trace = assistant(MESSAGES[0], "order service crashes")
        step = trace["steps"][-1]
        self.assertEqual((step["tries"], step["name"]), (3, "get_order"))
        self.assertIn("TimeoutError", trace["error"])

    def test_steps_work_normally_outside_a_run(self):
        rec = Recorder()

        @rec.step("double")
        def double(n):
            return n * 2
        self.assertEqual(double(4), 8)


class CommandLine(unittest.TestCase):
    def test_reads_a_saved_trace(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "t.json"
            path.write_text(json.dumps(assistant(MESSAGES[0], "price is made up")), encoding="utf-8")
            done = subprocess.run([sys.executable, "-m", "forensics", str(path)], cwd=HERE, capture_output=True, text=True, encoding="utf-8")
            self.assertIn("Cause: decide#1 (invented detail", done.stdout)


if __name__ == "__main__":
    unittest.main()
