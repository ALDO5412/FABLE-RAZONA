"""Synthetic tests only; no real files or institutional integrations."""
import tempfile
import unittest
from pathlib import Path
from experiments.openjarvis_adapter.synthetic_memory import SyntheticMemory

class SyntheticMemoryTests(unittest.TestCase):
    def test_restart_and_isolation(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "synthetic.sqlite"
            a = SyntheticMemory(path)
            a.put("SYNTHETIC_T1", "SYNTHETIC_U1", "SYNTHETIC_M1", "SYNTHETIC_DATA:alpha")
            a.close()
            b = SyntheticMemory(path)
            self.assertEqual(b.get("SYNTHETIC_T1", "SYNTHETIC_U1", "SYNTHETIC_M1"), "SYNTHETIC_DATA:alpha")
            self.assertIsNone(b.get("SYNTHETIC_T2", "SYNTHETIC_U1", "SYNTHETIC_M1"))
            self.assertIsNone(b.get("SYNTHETIC_T1", "SYNTHETIC_U2", "SYNTHETIC_M1"))
            self.assertEqual(b.delete("SYNTHETIC_T1", "SYNTHETIC_U1", "SYNTHETIC_M1"), 1)
            self.assertIsNone(b.get("SYNTHETIC_T1", "SYNTHETIC_U1", "SYNTHETIC_M1"))
            b.close()

    def test_reject_non_synthetic(self):
        with tempfile.TemporaryDirectory() as tmp:
            m = SyntheticMemory(Path(tmp) / "test.sqlite")
            with self.assertRaises(ValueError):
                m.put("REAL", "SYNTHETIC_U1", "SYNTHETIC_M1", "SYNTHETIC_DATA:x")
            with self.assertRaises(ValueError):
                m.put("SYNTHETIC_T1", "SYNTHETIC_U1", "SYNTHETIC_M1", "real payload")
            m.close()

if __name__ == "__main__":
    unittest.main()
