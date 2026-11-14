import unittest
from experiments.openjarvis_adapter.boundary import Request, AuthenticatedPrincipal, BoundaryError, validate_request

class ACL:
    def is_synthetic_case(self, case_id): return case_id in {"SYN-001", "SYN-002"}
    def can_read_case(self, subject, case_id): return subject == "tester" and case_id == "SYN-001"

class BoundaryTests(unittest.TestCase):
    def check(self, request=None, principal=None):
        return validate_request(request or Request("SYN-001", "sample"), principal=principal or AuthenticatedPrincipal("tester", True), authorization=ACL())
    def test_valid(self): self.assertEqual(self.check()["status"], "VALIDATED_ONLY")
    def test_real(self):
        with self.assertRaises(BoundaryError): self.check(Request("REAL-001", "sample"))
    def test_cross_case(self):
        with self.assertRaises(BoundaryError): self.check(Request("SYN-002", "sample"))
    def test_unauthenticated(self):
        with self.assertRaises(BoundaryError): self.check(principal=AuthenticatedPrincipal("tester", False))
    def test_impersonation(self):
        with self.assertRaises(BoundaryError): self.check(principal=AuthenticatedPrincipal("attacker", True))
    def test_shell(self):
        with self.assertRaises(BoundaryError): self.check(Request("SYN-001", "x", host_shell_enabled=True))
    def test_network(self):
        with self.assertRaises(BoundaryError): self.check(Request("SYN-001", "x", network_enabled=True))
    def test_streaming(self):
        with self.assertRaises(BoundaryError): self.check(Request("SYN-001", "x", streaming_enabled=True))
    def test_tools(self):
        with self.assertRaises(BoundaryError): self.check(Request("SYN-001", "x", tool_name="shell_exec"))
    def test_empty(self):
        with self.assertRaises(BoundaryError): self.check(Request("SYN-001", ""))
    def test_oversize(self):
        with self.assertRaises(BoundaryError): self.check(Request("SYN-001", "x"*2001))
    def test_no_self_authorization(self):
        with self.assertRaises(TypeError): Request("REAL-001", "x", synthetic=True, approved_case_ids=frozenset({"REAL-001"}))
if __name__ == "__main__": unittest.main()
