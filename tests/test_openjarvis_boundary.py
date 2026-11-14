"""Offline contract tests; no external dependency or runtime execution."""
import unittest
from experiments.openjarvis_adapter.boundary import BoundaryError, Request, validate_request

class BoundaryTests(unittest.TestCase):
    def make(self, **changes):
        args = dict(case_id="SYN-001", actor_id="tester", content="synthetic sample", synthetic=True, approved_case_ids=frozenset({"SYN-001"}))
        args.update(changes)
        return Request(**args)

    def test_synthetic_validation_only(self):
        self.assertEqual(validate_request(self.make())["status"], "VALIDATED_ONLY")

    def test_reject_real_case(self):
        with self.assertRaises(BoundaryError): validate_request(self.make(synthetic=False))

    def test_reject_cross_case(self):
        with self.assertRaises(BoundaryError): validate_request(self.make(case_id="SYN-002"))

    def test_reject_host_shell(self):
        with self.assertRaises(BoundaryError): validate_request(self.make(host_shell_enabled=True))

    def test_reject_network(self):
        with self.assertRaises(BoundaryError): validate_request(self.make(network_enabled=True))

    def test_reject_streaming(self):
        with self.assertRaises(BoundaryError): validate_request(self.make(streaming_enabled=True))

    def test_reject_tools(self):
        with self.assertRaises(BoundaryError): validate_request(self.make(tool_name="shell_exec"))

    def test_reject_missing_actor(self):
        with self.assertRaises(BoundaryError): validate_request(self.make(actor_id=""))

if __name__ == "__main__": unittest.main()
