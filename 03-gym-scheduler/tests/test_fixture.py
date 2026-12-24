import json
import unittest
from pathlib import Path

from tests.make_fixture import build


class FixtureMatchesPython(unittest.TestCase):
    def test_fixture_is_current(self):
        saved = json.loads((Path(__file__).parent / "fixtures" / "sample_plan.json").read_text(encoding="utf-8"))
        self.assertEqual(saved, build(), "Run: python3 -m tests.make_fixture")
