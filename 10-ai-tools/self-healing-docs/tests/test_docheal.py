import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from docheal import heal, scan
from docheal.example import build
from docheal.scan import remember

HERE = Path(__file__).resolve().parent.parent


class Project(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def write(self, code, doc):
        (self.root / "app.py").write_text(code, encoding="utf-8")
        (self.root / "README.md").write_text(doc, encoding="utf-8")

    def kinds(self):
        return [p.kind for p in scan(self.root)]


class Example(Project):
    def test_heals_the_safe_ones_and_leaves_the_rest(self):
        build(self.root)
        _, fixed, left = heal(self.root, write=True)
        text = (self.root / "README.md").read_text(encoding="utf-8")
        self.assertIn('get_forecast("Kingston", days=2)', text)
        self.assertIn("MAX_CITIES = 20", text)
        self.assertIn("--silent", text)
        self.assertIn("(docs/setup.md)", text)
        self.assertIn("send_alert(phone, text, channel, urgent=False)", text)
        # A new required argument and a changed setting need someone who knows the right value.
        self.assertEqual(sorted(p.kind for p in left), ["missing argument", "missing setting"])
        self.assertEqual(sorted((p.kind) for p in scan(self.root)), ["missing argument", "missing setting"])

    def test_showing_repairs_changes_nothing(self):
        build(self.root)
        before = (self.root / "README.md").read_text(encoding="utf-8")
        diff, _, _ = heal(self.root)
        self.assertIn("+", diff)
        self.assertEqual(before, (self.root / "README.md").read_text(encoding="utf-8"))


class Rules(Project):
    def test_renamed_argument(self):
        self.write("def pay(amount, card):\n    return amount\n", "```python\npay(amount=5, card='x')\n```\n")
        remember(self.root)
        (self.root / "app.py").write_text("def pay(total, card):\n    return total\n", encoding="utf-8")
        heal(self.root, write=True)
        self.assertIn("pay(total=5, card='x')", (self.root / "README.md").read_text(encoding="utf-8"))

    def test_methods_and_classes(self):
        self.write("class Shop:\n    def __init__(self, name):\n        pass\n    def sell(self, item, price):\n        pass\n", "```python\nshop = Shop('A')\nshop.sell('tea')\nShop()\n```\n")
        self.assertEqual(self.kinds(), ["missing argument"] * 2)

    def test_a_similar_name_is_only_a_suggestion(self):
        self.write("def load_users(path):\n    return path\n", "Use `load_users(path)`.\n")
        remember(self.root)
        (self.root / "app.py").write_text("def load_user(path, id):\n    return path + id\n", encoding="utf-8")
        problem = scan(self.root)[0]
        self.assertIsNone(problem.fix)
        self.assertIn("load_user", problem.message)

    def test_leaves_other_peoples_functions_and_flags_alone(self):
        self.write("def mine(a):\n    return a\n", "```python\nprint('x')\nrequests.get('u', timeout=3)\njson.dumps({})\n```\n`git push --force` and `len(x)`\n\n[site](https://example.com)\n")
        remember(self.root)
        self.assertEqual(self.kinds(), [])

    def test_optional_arguments_can_be_left_out(self):
        self.write("def get(url, timeout=5):\n    return url\n", "`get(url)` or `get(url, timeout=30)`\n")
        self.assertEqual(self.kinds(), [])

    def test_an_old_default_is_updated(self):
        self.write("def get(url, timeout=5):\n    return url\n", "`get(url, timeout=5)`\n")
        remember(self.root)
        (self.root / "app.py").write_text("def get(url, timeout=9):\n    return url\n", encoding="utf-8")
        heal(self.root, write=True)
        self.assertIn("get(url, timeout=9)", (self.root / "README.md").read_text(encoding="utf-8"))

    def test_ignore_comment(self):
        self.write("def f(a):\n    pass\n", "<!-- docheal: ignore -->\n`f(a, b)`\n\n`f(a, c)`\n")
        self.assertEqual(len(self.kinds()), 1)

    def test_never_runs_the_code(self):
        self.write("raise SystemExit('ran!')\ndef f(a):\n    pass\n", "`f(a)`\n")
        self.assertEqual(self.kinds(), [])


class CommandLine(Project):
    def test_exit_codes(self):
        build(self.root)
        go = lambda *a: subprocess.run([sys.executable, "-m", "docheal", *a, str(self.root)], cwd=HERE, capture_output=True, text=True, encoding="utf-8")
        done = go("check")
        self.assertEqual(done.returncode, 1)
        self.assertIn("can be healed", done.stdout)


class OwnDocs(unittest.TestCase):
    def test_the_docs_in_this_folder_match_their_code(self):
        for tool in ("semantic-cache", "cost-autopilot", "regression-detector", "failure-forensics", "self-healing-docs"):
            with self.subTest(tool):
                self.assertEqual([f"{p.file}:{p.line} {p.message}" for p in scan(HERE.parent / tool)], [])


if __name__ == "__main__":
    unittest.main()
