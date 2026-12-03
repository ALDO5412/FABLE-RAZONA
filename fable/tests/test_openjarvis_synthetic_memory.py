"""No institutional data; temporary SQLite files and ephemeral keys only."""
import os
import importlib.util
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path
_module_path = Path(__file__).resolve().parents[1] / "experiments" / "openjarvis_adapter" / "synthetic_memory.py"
_spec = importlib.util.spec_from_file_location("openjarvis_synthetic_memory_under_test", _module_path)
_module = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_module)
SyntheticMemory = _module.SyntheticMemory
from cryptography.exceptions import InvalidTag

T = "SYNTHETIC_T1"
U = "SYNTHETIC_U1"
M = "SYNTHETIC_M1"
V = "SYNTHETIC_DATA:alpha"

class SyntheticMemoryTests(unittest.TestCase):
    def test_restart_encryption_and_isolation(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "synthetic.sqlite"
            key = os.urandom(32)
            a = SyntheticMemory(path, test_key=key)
            a.put(T, U, M, V)
            a.close()
            self.assertNotIn(V.encode(), path.read_bytes())
            b = SyntheticMemory(path, test_key=key)
            self.assertEqual(b.get(T, U, M), V)
            self.assertIsNone(b.get("SYNTHETIC_T2", U, M))
            self.assertIsNone(b.get(T, "SYNTHETIC_U2", M))
            self.assertEqual(b.delete(T, U, M), 1)
            self.assertIsNone(b.get(T, U, M))
            b.close()

    def test_wrong_key_and_tampering(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "synthetic.sqlite"
            key = os.urandom(32)
            a = SyntheticMemory(path, test_key=key)
            a.put(T, U, M, V)
            a.close()
            b = SyntheticMemory(path, test_key=os.urandom(32))
            with self.assertRaises(InvalidTag):
                b.get(T, U, M)
            b.close()
            db = sqlite3.connect(path)
            db.execute("UPDATE synthetic_memories SET ciphertext = X'0000'")
            db.commit()
            db.close()
            c = SyntheticMemory(path, test_key=key)
            with self.assertRaises(InvalidTag):
                c.get(T, U, M)
            c.close()

    def test_reject_non_synthetic(self):
        with tempfile.TemporaryDirectory() as tmp:
            m = SyntheticMemory(Path(tmp) / "test.sqlite", test_key=os.urandom(32))
            with self.assertRaises(ValueError):
                m.put("REAL", U, M, V)
            with self.assertRaises(ValueError):
                m.put(T, U, M, "real payload")
            m.close()

if __name__ == "__main__":
    unittest.main()
