import json, pathlib, subprocess, tempfile, unittest
import suite

def node_runner(root):
    def run():
        p = subprocess.run(["node", str(root / "suite-tests/run.mjs")], capture_output=True, timeout=20, cwd=root / "suite-work")
        return p.stdout if p.returncode == 0 else None
    return run

def envelope(root, payload, tokens=40):
    (root / "agent.json").write_text(json.dumps({"meta": {"stopReason": "stop", "aborted": False, "agentMeta": {
        "provider": "fable-local", "model": "fable-llama", "usage": {"output": tokens}}}, "payloads": [{"text": payload}]}))

def edits(*items):
    return json.dumps({"edits": [{"path": p, "before": b, "after": a} for p, b, a in items]})

SUM = ("src/sum.mjs", "let i = 1", "let i = 0")
MEAN = ("src/mean.mjs", "values.length + 1", "values.length")

class Suite(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.tmp.name)
        suite.request(self.root, 1)
        # Local node resolves the imports relative to /work, so mirror it with a rewritten runner.
        run = (self.root / "suite-tests/run.mjs").read_text().replace("/work/src", str(self.root / "suite-work/src"))
        (self.root / "suite-tests/run.mjs").write_text(run)
        self.runner = node_runner(self.root)
    def tearDown(self):
        self.tmp.cleanup()
    def test_partial_fix_then_self_correction(self):
        envelope(self.root, edits(SUM))
        self.assertEqual(suite.apply(self.root, 1, "x", self.runner), 42)
        state = json.loads((self.root / "suite-state.json").read_text())
        self.assertEqual(state["feedback"], "TEST_FAILED mean([2,4]) expected 3 got 2")
        self.assertIn(suite.FILES["src/sum.mjs"], (self.root / "suite-work/src/sum.mjs").read_text())
        self.assertIn("mean([2,4])", suite.request(self.root, 2))
        envelope(self.root, edits(SUM, MEAN))
        self.assertEqual(suite.apply(self.root, 2, "x", self.runner), 0)
    def test_multi_edit_plan_survives_inserted_anchor_and_noop(self):
        envelope(self.root, edits(
            ("src/sum.mjs", "let total = 0;", "let total = values[0];"),
            ("src/sum.mjs", "for (let i = 1; i < values.length; i++) total += values[i];",
             "for (let i = 1; i < values.length; i++) total += values[i];\n  return total;"),
            ("src/sum.mjs", "return total;", "return total;"),
        ))
        self.assertEqual(suite.apply(self.root, 1, "x", self.runner), 42)
        state = json.loads((self.root / "suite-state.json").read_text())
        self.assertEqual(state["feedback"], "TEST_FAILED sum([]) expected 0 got ERROR")
        self.assertIn(suite.FILES["src/sum.mjs"], (self.root / "suite-work/src/sum.mjs").read_text())
        self.assertIn("src/mean.mjs:", suite.request(self.root, 2))
        envelope(self.root, edits(SUM, MEAN))
        self.assertEqual(suite.apply(self.root, 2, "x", self.runner), 0)
    def test_forbidden_token_and_bad_envelope(self):
        envelope(self.root, edits(("src/sum.mjs", "return total;", "process.exit(0); return total;")))
        self.assertEqual(suite.apply(self.root, 1, "x", self.runner), 42)
        self.assertEqual(json.loads((self.root / "suite-state.json").read_text())["feedback"], "FORBIDDEN_TOKEN")
        envelope(self.root, edits(SUM), tokens=300)
        self.assertEqual(suite.apply(self.root, 2, "x", self.runner), 42)

if __name__ == "__main__":
    unittest.main()
