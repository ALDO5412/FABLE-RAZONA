"""Fail-fast imports for the isolated OpenJarvis synthetic CI boundary."""
import importlib
import unittest


class OpenJarvisImports(unittest.TestCase):
    def test_crypto_dependency(self):
        module = importlib.import_module("cryptography.hazmat.primitives.ciphers.aead")
        self.assertTrue(hasattr(module, "AESGCM"))

    def test_isolated_memory_module(self):
        module = importlib.import_module("experiments.openjarvis_adapter.synthetic_memory")
        self.assertTrue(hasattr(module, "SyntheticMemoryStore"))


if __name__ == "__main__":
    unittest.main()
