"""WORM P0-3 synthetic contract tests; no production sink or secrets."""
import unittest
from experiments.openjarvis_adapter.worm_gate import (
    WormGateUnavailable, authorize_synthetic_operation, make_intent,
)


class SyntheticSink:
    def __init__(self):
        self.events = []

    def append_and_ack(self, event):
        self.events.append(event)
        return {"event_id": event.event_id, "sha256": event.event_sha256}


class SyntheticVerifier:
    def verify(self, receipt, event):
        return (isinstance(receipt, dict)
                and receipt.get("event_id") == event.event_id
                and receipt.get("sha256") == event.event_sha256)


class WormGateTests(unittest.TestCase):
    def setUp(self):
        self.kw = dict(trace_id="trace-synthetic", actor_id="actor-synthetic",
                       resource_id="synthetic-1", operation="read")

    def invoke(self, sink, verifier, action):
        return authorize_synthetic_operation(**self.kw, sink=sink,
                                             verifier=verifier, action=action)

    def test_event_fields_integrity_and_verified_preflight(self):
        sink = SyntheticSink()
        verifier = SyntheticVerifier()
        order = []
        def action():
            self.assertEqual(len(sink.events), 1)
            order.append("executed")
            return "ok"
        self.assertEqual(self.invoke(sink, verifier, action), "ok")
        self.assertEqual(order, ["executed"])
        event = sink.events[0]
        self.assertEqual(event.outcome, "INTENT")
        self.assertEqual(event.operation, "read")
        self.assertEqual(event.actor_id, "actor-synthetic")
        self.assertEqual(event.resource_id, "synthetic-1")
        self.assertEqual(len(event.event_sha256), 64)
        self.assertTrue(event.occurred_at)

    def test_sink_unavailable_never_executes(self):
        class DownSink:
            def append_and_ack(self, event):
                raise ConnectionError("synthetic WORM outage")
        executed = []
        with self.assertRaises(WormGateUnavailable):
            self.invoke(DownSink(), SyntheticVerifier(),
                        lambda: executed.append(True))
        self.assertEqual(executed, [])

    def test_empty_receipt_never_executes(self):
        class EmptySink:
            def append_and_ack(self, event): return ""
        executed = []
        with self.assertRaises(WormGateUnavailable):
            self.invoke(EmptySink(), SyntheticVerifier(),
                        lambda: executed.append(True))
        self.assertEqual(executed, [])

    def test_forged_receipt_never_executes(self):
        class ForgedSink:
            def append_and_ack(self, event):
                return {"event_id": event.event_id, "sha256": "0" * 64}
        executed = []
        with self.assertRaises(WormGateUnavailable):
            self.invoke(ForgedSink(), SyntheticVerifier(),
                        lambda: executed.append(True))
        self.assertEqual(executed, [])

    def test_verifier_failure_never_executes(self):
        class BrokenVerifier:
            def verify(self, receipt, event):
                raise TimeoutError("synthetic verifier unavailable")
        executed = []
        with self.assertRaises(WormGateUnavailable):
            self.invoke(SyntheticSink(), BrokenVerifier(),
                        lambda: executed.append(True))
        self.assertEqual(executed, [])

    def test_missing_dependencies_fail_closed(self):
        with self.assertRaises(WormGateUnavailable):
            self.invoke(None, SyntheticVerifier(), lambda: "unreachable")
        with self.assertRaises(WormGateUnavailable):
            self.invoke(SyntheticSink(), None, lambda: "unreachable")

    def test_institutional_resource_denied(self):
        with self.assertRaises(WormGateUnavailable):
            make_intent(trace_id="trace", actor_id="actor",
                        resource_id="real-case", operation="read")


if __name__ == "__main__":
    unittest.main()
