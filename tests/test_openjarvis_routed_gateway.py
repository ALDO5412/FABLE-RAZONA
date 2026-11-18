"""Synthetic-only route-to-identity-to-case authorization composition tests."""
import unittest

from experiments.openjarvis_adapter.boundary import BoundaryError, Request
from experiments.openjarvis_adapter.route_policy import RoutePolicy, RoutePolicyRegistry
from experiments.openjarvis_adapter.server_gate import authorize_routed_synthetic_request


class Verifier:
    def __init__(self, subject="tester"):
        self.subject = subject
        self.calls = 0

    def verify(self, token):
        self.calls += 1
        if token != "synthetic-token":
            raise ValueError("bad token")
        return self.subject


class ACL:
    def __init__(self, allowed=True):
        self.allowed = allowed

    def is_synthetic_case(self, case_id):
        return case_id == "SYN-001"

    def can_read_case(self, subject, case_id):
        return self.allowed and subject == "tester" and case_id == "SYN-001"


class RoutedGatewayTests(unittest.TestCase):
    def setUp(self):
        self.policies = RoutePolicyRegistry([
            RoutePolicy("POST", "/v1/chat/completions", "synthetic.preview")
        ])
        self.request = Request("SYN-001", "synthetic payload")

    def authorize(self, *, method="POST", route="/v1/chat/completions",
                  header="Bearer synthetic-token", verifier=None, acl=None):
        return authorize_routed_synthetic_request(
            header, self.request, method=method,
            server_route_template=route, policies=self.policies,
            verifier=verifier or Verifier(), authorization=acl or ACL(),
        )

    def test_all_controls_allow_context_only(self):
        result = self.authorize()
        self.assertEqual(result.operation, "synthetic.preview")
        self.assertEqual(result.verified.case_id, "SYN-001")
        self.assertEqual(result.verified.principal.subject, "tester")

    def test_unknown_route_denied_before_token_validation(self):
        verifier = Verifier()
        with self.assertRaises(BoundaryError):
            self.authorize(route="/api/config", verifier=verifier)
        self.assertEqual(verifier.calls, 0)

    def test_wrong_method_denied(self):
        with self.assertRaises(BoundaryError):
            self.authorize(method="GET")

    def test_invalid_token_denied(self):
        with self.assertRaises(BoundaryError):
            self.authorize(header="Bearer invalid")

    def test_missing_case_grant_denied(self):
        with self.assertRaises(BoundaryError):
            self.authorize(acl=ACL(allowed=False))

    def test_cross_subject_denied(self):
        with self.assertRaises(BoundaryError):
            self.authorize(verifier=Verifier(subject="other"))


if __name__ == "__main__":
    unittest.main()
