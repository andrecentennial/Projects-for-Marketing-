import os
import random
import tempfile
import unittest

from semcache import Hit, Miss, SemanticCache
from semcache.bench import run_fixed, run_verified, traffic
from semcache.decide import recheck_chance
from semcache.guards import cacheable, conflict


class Decisions(unittest.TestCase):
    def test_never_reuses_before_checking(self):
        self.assertEqual(recheck_chance(0.99, [], 0.02), 1.0)

    def test_trust_grows_with_right_answers_and_falls_with_wrong_ones(self):
        few, many = recheck_chance(0.85, [(0.85, True)] * 3, 0.02), recheck_chance(0.85, [(0.85, True)] * 50, 0.02)
        self.assertLess(many, few)
        self.assertGreater(recheck_chance(0.85, [(0.85, True)] * 25 + [(0.85, False)] * 25, 0.02), 0.9)

    def test_a_looser_limit_rechecks_less(self):
        seen = [(0.8, True)] * 20
        self.assertLessEqual(recheck_chance(0.8, seen, 0.1), recheck_chance(0.8, seen, 0.01))


class Guards(unittest.TestCase):
    def test_blocks_lookalikes(self):
        self.assertEqual(conflict("Refund order 1182", "Refund order 1183"), "different numbers")
        self.assertEqual(conflict("Do you ship to Canada?", "Do you ship to Jamaica?"), "different names")
        self.assertIsNotNone(conflict("enable alerts", "disable alerts"))
        self.assertIsNotNone(conflict("Can I return it?", "Can I not return it?"))
        self.assertIsNone(conflict("How do I reset my password?", "password reset steps"))

    def test_personal_and_live_questions_are_not_cached(self):
        self.assertFalse(cacheable("Where is my order?"))
        self.assertFalse(cacheable("What's the weather today"))
        self.assertTrue(cacheable("How do I return an item?"))


class Cache(unittest.TestCase):
    def test_exact_repeat_is_free_and_ignores_case(self):
        cache, calls = SemanticCache(), []
        for q in ("How do refunds work?", "how do  refunds work?"):
            answer, _ = cache.ask(q, lambda q: calls.append(q) or "Like this.")
        self.assertEqual((answer, len(calls)), ("Like this.", 1))

    def test_scopes_never_share(self):
        cache = SemanticCache()
        cache.ask("What's the plan price?", lambda _: "$5", scope="acme")
        self.assertIsInstance(cache.lookup("What's the plan price?", "globex"), Miss)

    def test_learns_to_reuse_a_paraphrase(self):
        cache = SemanticCache(max_error=0.05, rng=random.Random(3))
        cache.ask("How do I reset my password?", lambda _: "Use the link.")
        kinds = [type(cache.ask("I forgot my password, how do I reset it", lambda _: "Use the link.")[1]) for _ in range(80)]
        self.assertIs(kinds[0], Miss)
        self.assertIn(Hit, kinds)

    def test_expires(self):
        now = [0.0]
        cache = SemanticCache(ttl=10, clock=lambda: now[0])
        cache.ask("Is it open?", lambda _: "Yes")
        now[0] = 11
        self.assertIsInstance(cache.lookup("Is it open?"), Miss)
        self.assertEqual(cache.ask("Is it open?", lambda _: "No")[0], "No")
        self.assertEqual(cache.lookup("Is it open?").answer, "No")

    def test_survives_a_restart(self):
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "c.db")
            first = SemanticCache(path)
            first.ask("What is HST?", lambda _: "A sales tax.")
            first.db.close()
            second = SemanticCache(path)
            self.assertEqual(second.lookup("What is HST?").answer, "A sales tax.")
            second.db.close()


class Benchmark(unittest.TestCase):
    def test_stays_under_the_limit_where_a_fixed_cutoff_does_not(self):
        stream = traffic(1500, seed=11)
        learned = run_verified(stream, 0.02)
        self.assertLess(learned["wrong"], 0.02)
        self.assertGreater(learned["hit_rate"], 0.3)
        self.assertGreater(run_fixed(stream, 0.7)["wrong"], learned["wrong"])


if __name__ == "__main__":
    unittest.main()
