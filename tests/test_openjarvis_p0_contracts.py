"""Offline contract tests. Adapters below are test doubles, NOT institutional services."""
import unittest
from experiments.openjarvis_adapter.boundary import Request, BoundaryError
from experiments.openjarvis_adapter.server_gate import authorize_synthetic_request
from experiments.openjarvis_adapter.audit_contract import audited_synthetic_call

class Verifier:
    def verify(self, token):
        if token != "test-valid-token":
            raise ValueError("invalid token")
        return "test-subject"

class ACL:
    def is_synthetic_case(self, case_id):
        return case_id == "synthetic-1"
    def can_read_case(self, subject, case_id):
        return subject == "test-subject" and case_id == "synthetic-1"

class Sink:
    def __init__(self):
        self.events = []
    def append_and_ack(self, event):
        self.events.append(event)
        return "test-receipt"

class ContractTests(unittest.TestCase):
    def setUp(self):
        self.req = Request("synthetic-1", "SYNTHETIC_TEST: ping")
        self.verifier = Verifier()
        self.acl = ACL()
    def authorize(self, header, request=None):
        return authorize_synthetic_request(header, request or self.req,
                                           verifier=self.verifier, authorization=self.acl)
    def test_valid_token_and_acl(self):
        self.assertEqual(self.authorize("Bearer test-valid-token").principal.subject, "test-subject")
    def test_missing_token(self):
        with self.assertRaises(BoundaryError): self.authorize(None)
    def test_invalid_token(self):
        with self.assertRaises(BoundaryError): self.authorize("Bearer bad")
    def test_malformed_token(self):
        with self.assertRaises(BoundaryError): self.authorize("Basic test-valid-token")
    def test_insufficient_acl(self):
        with self.assertRaises(BoundaryError):
            self.authorize("Bearer test-valid-token", Request("synthetic-2", "SYNTHETIC_TEST: ping"))
    def test_no_tools_or_network(self):
        with self.assertRaises(BoundaryError):
            self.authorize("Bearer test-valid-token", Request("synthetic-1", "SYNTHETIC_TEST: ping", network_enabled=True))
    def test_non_synthetic(self):
        with self.assertRaises(BoundaryError):
            self.authorize("Bearer test-valid-token", Request("institutional-1", "SYNTHETIC_TEST: ping"))
    def test_audit_success(self):
        sink = Sink()
        self.assertEqual(audited_synthetic_call(trace_id="trace-1", actor_id="test-subject",
                         case_id="synthetic-1", action=lambda: "OK", sink=sink), "OK")
        self.assertEqual(sink.events[0].outcome, "SUCCESS")
        self.assertEqual(sink.events[0].trace_id, "trace-1")
    def test_audit_failure(self):
        sink = Sink()
        def fail(): raise RuntimeError("synthetic failure")
        with self.assertRaises(RuntimeError):
            audited_synthetic_call(trace_id="trace-2", actor_id="test-subject",
                                   case_id="synthetic-1", action=fail, sink=sink)
        self.assertEqual(sink.events[0].outcome, "ERROR")
    def test_audit_receipt_required(self):
        class BrokenSink:
            def append_and_ack(self, event): return ""
        with self.assertRaises(RuntimeError):
            audited_synthetic_call(trace_id="trace-3", actor_id="test-subject",
                                   case_id="synthetic-1", action=lambda: "OK", sink=BrokenSink())

if __name__ == "__main__":
    unittest.main()
