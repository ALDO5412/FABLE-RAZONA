"""Synthetic-only E2E contract; deterministic inference stub, no OpenJarvis engine."""
import tempfile
import unittest
from pathlib import Path
from experiments.openjarvis_adapter.boundary import (
    Request, AuthenticatedPrincipal, BoundaryError
)
from experiments.openjarvis_adapter.safe_runner import (
    run_openjarvis, run_experimental_synthetic
)
from experiments.openjarvis_adapter.server_acl import (
    SQLiteServerACL, initialize_synthetic_schema
)
import sqlite3

class ExperimentalSyntheticE2E(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        db = str(Path(self.tmp.name) / "synthetic.sqlite")
        initialize_synthetic_schema(db)
        with sqlite3.connect(db) as conn:
            conn.execute("INSERT INTO cases VALUES ('synthetic-1', 1, 1)")
            conn.execute("INSERT INTO cases VALUES ('real-1', 0, 1)")
            conn.execute("INSERT INTO grants VALUES ('tester', 'synthetic-1', 1)")
            conn.execute("INSERT INTO grants VALUES ('tester', 'real-1', 1)")
        self.acl = SQLiteServerACL(db)
        self.principal = AuthenticatedPrincipal(subject="tester", authenticated=True)
        self.calls = []
    def inference(self, prompt):
        self.calls.append(prompt)
        return "SYNTHETIC_OK"
    def test_success_synthetic(self):
        result = run_experimental_synthetic(
            Request("synthetic-1", "SYNTHETIC_TEST: ping"),
            principal=self.principal, authorization=self.acl,
            inference=self.inference, enabled=True)
        self.assertEqual(result.output, "SYNTHETIC_OK")
        self.assertEqual(self.calls, ["SYNTHETIC_TEST: ping"])
    def test_disabled_default(self):
        with self.assertRaises(BoundaryError):
            run_experimental_synthetic(
                Request("synthetic-1", "SYNTHETIC_TEST: ping"),
                principal=self.principal, authorization=self.acl,
                inference=self.inference)
        self.assertFalse(self.calls)
    def test_real_case_rejected_without_inference(self):
        with self.assertRaises(BoundaryError):
            run_experimental_synthetic(
                Request("real-1", "SYNTHETIC_TEST: ping"),
                principal=self.principal, authorization=self.acl,
                inference=self.inference, enabled=True)
        self.assertFalse(self.calls)
    def test_unmarked_rejected_without_inference(self):
        with self.assertRaises(BoundaryError):
            run_experimental_synthetic(
                Request("synthetic-1", "ping"),
                principal=self.principal, authorization=self.acl,
                inference=self.inference, enabled=True)
        self.assertFalse(self.calls)
    def test_main_runner_stays_blocked(self):
        with self.assertRaises(BoundaryError):
            run_openjarvis()
if __name__ == "__main__":
    unittest.main()
