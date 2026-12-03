"""Synthetic persistence tests; no institutional services or real cases."""
import os
import sqlite3
import tempfile
import unittest
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from experiments.openjarvis_adapter.synthetic_memory import SyntheticMemoryStore
from experiments.openjarvis_adapter.server_gate import VerifiedContext
from experiments.openjarvis_adapter.boundary import AuthenticatedPrincipal

class TestKMS:
    def __init__(self):
        self.key = AESGCM.generate_key(bit_length=256)
    def encrypt_data_key(self, plaintext_key, *, context):
        nonce = os.urandom(12)
        return "test-key", nonce + AESGCM(self.key).encrypt(nonce, plaintext_key, context)
    def decrypt_data_key(self, key_id, wrapped_key, *, context):
        if key_id != "test-key":
            raise PermissionError("unknown key")
        return AESGCM(self.key).decrypt(wrapped_key[:12], wrapped_key[12:], context)

def context(subject="test-actor", case="synthetic-case-1", authenticated=True):
    return VerifiedContext(AuthenticatedPrincipal(subject=subject, authenticated=authenticated), case)

class SyntheticMemoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = os.path.join(self.temp.name, "memory.sqlite")
        self.kms = TestKMS()
        self.store = SyntheticMemoryStore(self.path, kms=self.kms)
    def tearDown(self):
        self.temp.cleanup()
    def test_persists_after_reopen_and_no_plaintext(self):
        secret = b"SYNTHETIC_ONLY_PRIVATE_MARKER_8743"
        self.store.put(context(), "note", secret)
        reopened = SyntheticMemoryStore(self.path, kms=self.kms)
        self.assertEqual(reopened.get(context(), "note"), secret)
        with sqlite3.connect(self.path) as db:
            row = db.execute("SELECT wrapped_key,nonce,ciphertext FROM synthetic_memory").fetchone()
        self.assertTrue(all(secret not in part for part in row))
        self.assertNotIn(secret, open(self.path, "rb").read())
    def test_wrong_actor_rejected(self):
        self.store.put(context(), "note", b"synthetic-secret")
        with self.assertRaises(InvalidTag):
            self.store.get(context(subject="another-actor"), "note")
    def test_wrong_kms_rejected(self):
        self.store.put(context(), "note", b"synthetic-secret")
        with self.assertRaises(InvalidTag):
            SyntheticMemoryStore(self.path, kms=TestKMS()).get(context(), "note")
    def test_case_isolation(self):
        self.store.put(context(), "note", b"synthetic-secret")
        self.assertIsNone(self.store.get(context(case="synthetic-case-2"), "note"))
    def test_unauthenticated_denied(self):
        with self.assertRaises(PermissionError):
            self.store.put(context(authenticated=False), "note", b"synthetic-secret")
    def test_non_synthetic_case_denied(self):
        with self.assertRaises(PermissionError):
            self.store.put(context(case="institutional-case-1"), "note", b"synthetic-secret")
    def test_empty_payload_denied(self):
        with self.assertRaises(ValueError):
            self.store.put(context(), "note", b"")
if __name__ == "__main__":
    unittest.main()
