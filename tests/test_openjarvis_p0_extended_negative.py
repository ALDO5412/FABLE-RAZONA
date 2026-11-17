"""Additional synthetic negative P0 tests; not institutional accreditation."""
import unittest
from dataclasses import asdict
from cryptography.exceptions import InvalidTag
from experiments.openjarvis_adapter.boundary import Request, BoundaryError
from experiments.openjarvis_adapter.server_gate import authorize_synthetic_request
from experiments.openjarvis_adapter.envelope_crypto import encrypt, decrypt
from experiments.openjarvis_adapter.institutional_contracts import (
    InstitutionalIntegrationUnavailable, InstitutionalServices,
    require_institutional_services,
)
import os
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


class EphemeralTestKMS:
    def __init__(self):
        self.key = AESGCM.generate_key(bit_length=256)
        self.key_id = "synthetic-ephemeral"

    def encrypt_data_key(self, plaintext_key, *, context):
        nonce = os.urandom(12)
        return self.key_id, nonce + AESGCM(self.key).encrypt(nonce, plaintext_key, context)

    def decrypt_data_key(self, key_id, wrapped_key, *, context):
        if key_id != self.key_id:
            raise PermissionError("wrong synthetic key")
        return AESGCM(self.key).decrypt(wrapped_key[:12], wrapped_key[12:], context)


class Identity:
    def verify(self, token):
        if token != "synthetic-token":
            raise PermissionError("expired, revoked or invalid synthetic token")
        return "synthetic-actor"


class ServerACL:
    def is_synthetic_case(self, case_id):
        return case_id == "synthetic-allowed"

    def can_read_case(self, subject, case_id):
        return subject == "synthetic-actor" and case_id == "synthetic-allowed"


class P0NegativeTests(unittest.TestCase):
    def test_p01_reject_invalid_identity_and_context(self):
        for token, case in [
            ("revoked", "synthetic-allowed"),
            ("synthetic-token", "synthetic-denied"),
            ("synthetic-token", "real-case"),
        ]:
            with self.subTest(token=token, case=case):
                with self.assertRaises(BoundaryError):
                    authorize_synthetic_request(
                        "Bearer " + token, Request(case, "synthetic input"),
                        verifier=Identity(), authorization=ServerACL())

    def test_p01_acl_provider_failure_denies(self):
        class UnavailableACL(ServerACL):
            def can_read_case(self, subject, case_id):
                raise ConnectionError("synthetic ACL unavailable")
        with self.assertRaises((BoundaryError, ConnectionError)):
            authorize_synthetic_request(
                "Bearer synthetic-token",
                Request("synthetic-allowed", "synthetic input"),
                verifier=Identity(), authorization=UnavailableACL())

    def test_p02_envelope_does_not_contain_plaintext_or_data_key(self):
        kms = EphemeralTestKMS()
        plaintext = b"SYNTHETIC_TEST: " + b"nonpersisted-marker-" * 4
        envelope = encrypt(plaintext, kms=kms, context=b"synthetic-allowed")
        fields = asdict(envelope)
        self.assertEqual(set(fields), {"key_id", "wrapped_key", "nonce", "ciphertext"})
        for value in fields.values():
            if isinstance(value, bytes):
                self.assertNotIn(plaintext, value)
                self.assertNotIn(b"nonpersisted-marker-", value)
        self.assertEqual(decrypt(envelope, kms=kms, context=b"synthetic-allowed"), plaintext)

    def test_p02_wrong_key_and_context_fail(self):
        kms = EphemeralTestKMS()
        envelope = encrypt(b"synthetic secret", kms=kms, context=b"synthetic-allowed")
        with self.assertRaises(InvalidTag):
            decrypt(envelope, kms=EphemeralTestKMS(), context=b"synthetic-allowed")
        with self.assertRaises(InvalidTag):
            decrypt(envelope, kms=kms, context=b"synthetic-denied")

    def test_p04_missing_and_simulated_providers_cannot_enable(self):
        class Simulated:
            def verify_bearer(self, token): return "synthetic-actor"
            def can_access(self, subject, case_id): return True
            def encrypt_data_key(self, key, *, context): return ("fake", b"fake")
            def decrypt_data_key(self, key_id, wrapped_key, *, context): return b"0" * 32
            def append_and_ack(self, event): return "synthetic-ack"
        stub = Simulated()
        for services in (None, InstitutionalServices(stub, stub, stub, stub)):
            with self.subTest(configured=services is not None):
                with self.assertRaises(InstitutionalIntegrationUnavailable):
                    require_institutional_services(services, institutional_mode=True)

    def test_p04_disabled_mode_denies(self):
        with self.assertRaises(InstitutionalIntegrationUnavailable):
            require_institutional_services(None, institutional_mode=False)


if __name__ == "__main__":
    unittest.main()
