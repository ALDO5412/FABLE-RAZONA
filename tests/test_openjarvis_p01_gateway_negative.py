"""Negative security contract tests for the isolated OpenJarvis gateway.

No institutional credentials, network calls, or runtime activation.
"""
import unittest

from experiments.openjarvis_adapter.boundary import BoundaryError, Request
from experiments.openjarvis_adapter.server_gate import authorize_synthetic_request
from experiments.openjarvis_adapter.institutional_contracts import (
    InstitutionalIntegrationUnavailable, require_institutional_services,
)


class FakeVerifier:
    def __init__(self, valid=True, subject="synthetic-tester"):
        self.valid = valid
        self.subject = subject
        self.calls = 0

    def verify(self, token):
        self.calls += 1
        if not self.valid or token != "synthetic-token":
            raise ValueError("invalid, expired, or revoked token")
        return self.subject


class FakeACL:
    def __init__(self, allowed=True):
        self.allowed = allowed
        self.read_calls = 0

    def is_synthetic_case(self, case_id):
        return case_id == "SYN-001"

    def can_read_case(self, subject, case_id):
        self.read_calls += 1
        return self.allowed and subject == "synthetic-tester" and case_id == "SYN-001"


class P01GatewayNegativeTests(unittest.TestCase):
    def authorize(self, header="Bearer synthetic-token", verifier=None, acl=None):
        return authorize_synthetic_request(
            header, Request("SYN-001", "synthetic payload"),
            verifier=verifier or FakeVerifier(),
            authorization=acl or FakeACL(),
        )

    def test_valid_synthetic_request_only_returns_context(self):
        result = self.authorize()
        self.assertEqual(result.case_id, "SYN-001")
        self.assertEqual(result.principal.subject, "synthetic-tester")

    def test_missing_or_malformed_headers_fail_closed(self):
        for header in (None, "", "synthetic-token", "bearer synthetic-token",
                       "Bearer ", "Bearer synthetic token", "Bearer synthetic-token ",
                       "Bearer\tsynthetic-token", "Bearer synthetic-token\n"):
            with self.subTest(header=header), self.assertRaises(BoundaryError):
                self.authorize(header=header)

    def test_non_string_bearer_header_fails_closed(self):
        for header in (123, object(), [], {}):
            with self.subTest(header=type(header).__name__), self.assertRaises(BoundaryError):
                self.authorize(header=header)

    def test_expired_revoked_or_bad_signature_fail_closed(self):
        with self.assertRaises(BoundaryError):
            self.authorize(verifier=FakeVerifier(valid=False))

    def test_blank_or_untrusted_identity_fails_closed(self):
        for subject in ("", " ", None, " user", "user ", "user name", "user\\nname", "user\\tname"):
            with self.subTest(subject=subject), self.assertRaises(BoundaryError):
                self.authorize(verifier=FakeVerifier(subject=subject))

    def test_cross_subject_and_missing_grant_fail_closed(self):
        with self.assertRaises(BoundaryError):
            self.authorize(verifier=FakeVerifier(subject="other-user"))
        with self.assertRaises(BoundaryError):
            self.authorize(acl=FakeACL(allowed=False))

    def test_no_institutional_activation_with_mock_services(self):
        with self.assertRaises(InstitutionalIntegrationUnavailable):
            require_institutional_services(None, institutional_mode=True)
        with self.assertRaises(InstitutionalIntegrationUnavailable):
            require_institutional_services(object(), institutional_mode=True)


if __name__ == "__main__":
    unittest.main()
