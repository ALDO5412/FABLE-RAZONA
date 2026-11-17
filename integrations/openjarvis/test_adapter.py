"""Offline unit tests; never connect to an OpenJarvis server."""
import os
import unittest
from unittest.mock import patch
from adapter import run_synthetic, OpenJarvisDisabled

class IsolationTests(unittest.TestCase):
    def test_disabled_by_default(self):
        with patch.dict(os.environ, {}, clear=True):
            with self.assertRaises(OpenJarvisDisabled):
                run_synthetic("SYNTHETIC_TEST: hello")

    def test_requires_synthetic_gate(self):
        with patch.dict(os.environ, {"FABLE_OPENJARVIS_ENABLED": "true"}, clear=True):
            with self.assertRaises(OpenJarvisDisabled):
                run_synthetic("SYNTHETIC_TEST: hello")

    def test_rejects_unmarked_content(self):
        with patch.dict(os.environ, {"FABLE_OPENJARVIS_ENABLED": "true", "FABLE_OPENJARVIS_SYNTHETIC_ONLY": "true"}):
            with self.assertRaises(ValueError):
                run_synthetic("Expediente reservado")

    def test_rejects_remote_endpoint(self):
        with patch.dict(os.environ, {"FABLE_OPENJARVIS_ENABLED": "true", "FABLE_OPENJARVIS_SYNTHETIC_ONLY": "true"}):
            with self.assertRaises(ValueError):
                run_synthetic("SYNTHETIC_TEST: hello", endpoint="https://external.example")

if __name__ == "__main__":
    unittest.main()
