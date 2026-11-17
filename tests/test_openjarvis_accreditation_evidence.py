"""Negative tests: evidence inventory never grants operational authorization."""
import unittest
from experiments.openjarvis_adapter.accreditation_evidence import (
    REQUIRED, assess_evidence_inventory, authorize_institutional_execution,
)
from experiments.openjarvis_adapter.institutional_contracts import (
    InstitutionalIntegrationUnavailable, require_institutional_services,
)


class AccreditationEvidenceTests(unittest.TestCase):
    def test_empty_inventory_blocks_every_gate(self):
        findings = assess_evidence_inventory({})
        self.assertEqual(set(f.control for f in findings), set(REQUIRED))
        self.assertTrue(all(f.status == "BLOCKED_MISSING_EVIDENCE" for f in findings))

    def test_partial_evidence_remains_blocked(self):
        findings = assess_evidence_inventory({"P0-1": {"approved_identity_provider": "claimed"}})
        identity = next(f for f in findings if f.control == "P0-1")
        self.assertEqual(identity.status, "BLOCKED_MISSING_EVIDENCE")
        self.assertIn("issuer_audience_revocation_tests", identity.missing)

    def test_forged_full_inventory_never_grants_accreditation(self):
        forged = {control: {key: "self-asserted" for key in keys}
                  for control, keys in REQUIRED.items()}
        findings = assess_evidence_inventory(forged)
        self.assertTrue(all(f.status == "SUBMITTED_FOR_INDEPENDENT_REVIEW"
                            for f in findings))
        with self.assertRaises(PermissionError):
            authorize_institutional_execution(forged)
        with self.assertRaises(InstitutionalIntegrationUnavailable):
            require_institutional_services(None, institutional_mode=True)

    def test_malformed_inventory_cannot_pass(self):
        with self.assertRaises(TypeError):
            assess_evidence_inventory(["P0-1"])
        findings = assess_evidence_inventory({"P0-2": "fake evidence"})
        self.assertEqual(next(f for f in findings if f.control == "P0-2").status,
                         "BLOCKED_MISSING_EVIDENCE")

    def test_missing_human_signoff_blocks(self):
        forged = {control: {key: "claimed" for key in keys}
                  for control, keys in REQUIRED.items() if control != "HUMAN"}
        human = next(f for f in assess_evidence_inventory(forged)
                     if f.control == "HUMAN")
        self.assertEqual(human.status, "BLOCKED_MISSING_EVIDENCE")


if __name__ == "__main__":
    unittest.main()
