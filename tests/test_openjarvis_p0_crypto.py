"""Crypto tests with ephemeral test-only KMS; not evidence of institutional KMS."""
import os
import unittest
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag
from experiments.openjarvis_adapter.envelope_crypto import encrypt, decrypt

class EphemeralTestKMS:
    def __init__(self):
        self.key = AESGCM.generate_key(bit_length=256)
        self.key_id = "synthetic-test-key-1"
    def encrypt_data_key(self, plaintext_key, *, context):
        nonce = os.urandom(12)
        return self.key_id, nonce + AESGCM(self.key).encrypt(nonce, plaintext_key, context)
    def decrypt_data_key(self, key_id, wrapped_key, *, context):
        if key_id != self.key_id:
            raise PermissionError("wrong key id")
        return AESGCM(self.key).decrypt(wrapped_key[:12], wrapped_key[12:], context)

class CryptoTests(unittest.TestCase):
    def test_round_trip(self):
        kms = EphemeralTestKMS()
        env = encrypt(b"SYNTHETIC_TEST: secret", kms=kms, context=b"synthetic-1")
        self.assertNotIn(b"secret", env.ciphertext)
        self.assertEqual(decrypt(env, kms=kms, context=b"synthetic-1"), b"SYNTHETIC_TEST: secret")
    def test_wrong_key(self):
        env = encrypt(b"SYNTHETIC_TEST: secret", kms=EphemeralTestKMS(), context=b"synthetic-1")
        with self.assertRaises(InvalidTag):
            decrypt(env, kms=EphemeralTestKMS(), context=b"synthetic-1")
    def test_wrong_context(self):
        kms = EphemeralTestKMS()
        env = encrypt(b"SYNTHETIC_TEST: secret", kms=kms, context=b"synthetic-1")
        with self.assertRaises(InvalidTag):
            decrypt(env, kms=kms, context=b"synthetic-2")
    def test_empty_context_rejected(self):
        with self.assertRaises(ValueError):
            encrypt(b"synthetic", kms=EphemeralTestKMS(), context=b"")

if __name__ == "__main__":
    unittest.main()
