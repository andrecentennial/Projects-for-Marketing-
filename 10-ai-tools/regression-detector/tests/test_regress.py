import random
import subprocess
import sys
import unittest
from pathlib import Path

from regress import compare
from regress.checks import grade
from regress.example import build
from regress.stats import holm, mcnemar, sign_flip

HERE = Path(__file__).resolve().parent.parent
CHECK = {"equals": "yes"}


def made(results_before, results_after, **extra):
    cases = [{"id": str(i), "checks": CHECK, "tags": ["t"], **extra} for i in range(len(results_before))]
    pack = lambda results: {str(i): [{"output": "yes" if ok else "no"} for ok in (r if isinstance(r, list) else [r])] for i, r in enumerate(results)}
    return cases, pack(results_before), pack(results_after)


class Stats(unittest.TestCase):
    def test_mcnemar_matches_hand_worked_values(self):
        self.assertEqual(mcnemar(5, 0), 1 / 32)
        self.assertAlmostEqual(mcnemar(8, 2), 56 / 1024)
        self.assertEqual(mcnemar(0, 0), 1.0)

    def test_holm_matches_hand_worked_values(self):
        adjusted = holm({"a": 0.01, "b": 0.04, "c": 0.03})
        self.assertAlmostEqual(adjusted["a"], 0.03)
        self.assertAlmostEqual(adjusted["c"], 0.06)
        self.assertAlmostEqual(adjusted["b"], 0.06)

    def test_sign_flip_agrees_with_mcnemar(self):
        self.assertAlmostEqual(sign_flip([1.0] * 8 + [-1.0] * 2), mcnemar(8, 2), delta=0.015)

    def test_false_alarms_stay_near_the_limit(self):
        rng, alarms = random.Random(5), 0
        for _ in range(400):
            a = [rng.random() < 0.8 for _ in range(150)]
            b = [rng.random() < 0.8 for _ in range(150)]
            alarms += compare(*made(a, b)).overall.verdict == "fail"
        self.assertLess(alarms / 400, 0.07)


class Grading(unittest.TestCase):
    def test_checks(self):
        self.assertEqual(grade("Takes 5 days", {"contains": "5 DAYS", "avoids": ["week"], "max_words": 3}), [])
        self.assertEqual(grade("```json\n{\"a\": 1}\n```", {"json_keys": ["a"]}), [])
        self.assertEqual(grade("nope", {"json_keys": ["a"], "matches": r"^\d"}), ["json_keys", "matches"])
        with self.assertRaises(ValueError):
            grade("x", {"vibes": True})


class Comparing(unittest.TestCase):
    def test_identical_versions_pass(self):
        self.assertEqual(compare(*made([True, False] * 20, [True, False] * 20)).verdict, "pass")

    def test_a_real_drop_fails(self):
        self.assertEqual(compare(*made([True] * 60, [True] * 45 + [False] * 15)).verdict, "fail")

    def test_one_flip_is_not_a_regression_unless_it_must_pass(self):
        before, after = [True] * 40, [True] * 39 + [False]
        self.assertNotEqual(compare(*made(before, after)).verdict, "fail")
        self.assertEqual(compare(*made(before, after, critical=True)).verdict, "fail")

    def test_repeated_runs_use_pass_rates(self):
        report = compare(*made([[True] * 5] * 12, [[True, True, False, False, False]] * 12))
        self.assertEqual((report.verdict, round(report.overall.after, 2)), ("fail", 0.4))

    def test_missing_answers_are_an_error_not_a_pass(self):
        cases, before, after = made([True] * 5, [True] * 5)
        del after["3"]
        with self.assertRaisesRegex(ValueError, "3"):
            compare(cases, before, after)

    def test_finds_the_drop_that_the_average_hides(self):
        cases, runs = build()
        pack = {v: {r["id"]: [r] for r in rows} for v, rows in runs.items()}
        report = compare(cases, pack["before"], pack["after-upgrade"])
        self.assertNotEqual(report.overall.verdict, "fail")
        self.assertEqual([g.name for g in report.groups if g.verdict == "fail"], ["french"])


class CommandLine(unittest.TestCase):
    def go(self, after):
        return subprocess.run([sys.executable, "-m", "regress", "compare", "examples/cases.jsonl", "examples/before.jsonl", after], cwd=HERE, capture_output=True, text=True, encoding="utf-8")

    def test_exit_codes_can_stop_a_deploy(self):
        self.assertEqual(self.go("examples/after-small-edit.jsonl").returncode, 0)
        bad = self.go("examples/after-bad-prompt.jsonl")
        self.assertEqual(bad.returncode, 1)
        self.assertIn("must pass", bad.stdout)


if __name__ == "__main__":
    unittest.main()
