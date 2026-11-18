"""Integration inventory does not authorize institutional execution."""
import unittest

from experiments.openjarvis_adapter.institutional_preflight import (
    connect_institutional_services, inspect_dependencies,
)
from experiments.openjarvis_adapter.institutional_contracts import (
    InstitutionalIntegrationUnavailable, InstitutionalServices,
)


class FakeProvider:
    def verify_bearer(self, bearer): return "synthetic"
    def can_access(self, subject, case_id): return True
    def encrypt_data_key(self, plaintext_key, *, context): return ("fake", b"wrapped")
    def decrypt_data_key(self, key_id, wrapped_key, *, context): return b"x" * 32
    def append_and_ack(self, event): return "fake-receipt"


class PreflightTests(unittest.TestCase):
    def test_missing_dependencies(self):
        status = inspect_dependencies(None)
        self.assertFalse(status.identity_configured)
        self.assertFalse(status.institutional_attested)
        self.assertFalse(status.runtime_enabled)

    def test_all_methods_present_still_not_attested(self):
        provider = FakeProvider()
        status = inspect_dependencies(InstitutionalServices(
            provider, provider, provider, provider))
        self.assertTrue(all((
            status.identity_configured, status.acl_configured,
            status.kms_configured, status.worm_configured)))
        self.assertFalse(status.institutional_attested)
        self.assertFalse(status.runtime_enabled)

    def test_fake_provider_cannot_connect(self):
        provider = FakeProvider()
        with self.assertRaises(InstitutionalIntegrationUnavailable):
            connect_institutional_services(InstitutionalServices(
                provider, provider, provider, provider))


if __name__ == "__main__":
    unittest.main()
