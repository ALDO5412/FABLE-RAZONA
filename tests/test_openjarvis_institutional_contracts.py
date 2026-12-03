"""Synthetic negative contract tests; no secrets or institutional services accessed."""
import unittest
from experiments.openjarvis_adapter.institutional_contracts import (
    InstitutionalIntegrationUnavailable, InstitutionalServices,
    require_institutional_services,
)


class Stub:
    def verify_bearer(self, token): return "synthetic-user"
    def can_access(self, subject, case_id): return True
    def encrypt_data_key(self, plaintext_key, *, context): return ("fake", b"fake")
    def decrypt_data_key(self, key_id, wrapped_key, *, context): return b"0" * 32
    def append_and_ack(self, event): return "synthetic-receipt"


class InstitutionalContractsTests(unittest.TestCase):
    def test_disabled_mode_rejected(self):
        with self.assertRaises(InstitutionalIntegrationUnavailable):
            require_institutional_services(None)

    def test_missing_services_rejected(self):
        with self.assertRaises(InstitutionalIntegrationUnavailable):
            require_institutional_services(None, institutional_mode=True)

    def test_mock_cannot_enable_institutional_mode(self):
        fake = Stub()
        services = InstitutionalServices(fake, fake, fake, fake)
        with self.assertRaises(InstitutionalIntegrationUnavailable):
            require_institutional_services(services, institutional_mode=True)


if __name__ == "__main__":
    unittest.main()
