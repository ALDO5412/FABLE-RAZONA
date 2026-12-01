import unittest
from fable_runtime.policia import preflight
from fable_runtime.core import GateError

class TestPolicia(unittest.TestCase):
    def setUp(self):
        self.request = dict(case_id="TEST-JPL-2026", tribunal="Sintético", comuna="Test", materia="TRANSITO", hechos="Caso ficticio", fecha_hechos="2026-01-01")
    def test_preflight_never_releases(self):
        result = preflight(self.request)
        self.assertFalse(result["release_authorized"])
        self.assertFalse(result["competence_verified"])
    def test_real_case_blocked(self):
        with self.assertRaises(GateError):
            preflight(dict(self.request, case_id="REAL-123"))
    def test_missing_field(self):
        with self.assertRaises(GateError):
            preflight(dict(self.request, tribunal=""))
    def test_invalid_matter(self):
        with self.assertRaises(GateError):
            preflight(dict(self.request, materia="PENAL"))
    def test_invalid_date(self):
        with self.assertRaises(GateError):
            preflight(dict(self.request, fecha_hechos="2026-02-30"))
    def test_caller_cannot_authorize(self):
        self.assertFalse(preflight(dict(self.request, release_authorized=True, ready_for_cases=True))["release_authorized"])

    def test_invalid_synthetic_identifiers(self):
        for value in ("TEST-JPL-", "TEST-JPL-../X", "TEST-JPL-"+ "A"*57, "TEST-JPL-abc"):
            with self.subTest(value=value), self.assertRaises(GateError):
                preflight(dict(self.request, case_id=value))
    def test_request_digest_changes(self):
        self.assertNotEqual(preflight(self.request)["request_sha256"],
                            preflight(dict(self.request, hechos="Otro hecho"))["request_sha256"])
    def test_procedural_review_not_certified(self):
        result = preflight(self.request)
        self.assertIn("MATERIAL_COMPETENCE", result["required_procedural_review"])
        self.assertFalse(result["competence_verified"])
    def test_invalid_input_type(self):
        with self.assertRaises(GateError):
            preflight([])

    def test_canonical_guard_requires_domain_review(self):
        from fable_runtime.core import FableGuard, canonical, sha256_bytes
        from unittest.mock import patch
        output={"claims":[], "jpl_request":self.request}
        envelope=dict(case_id=self.request["case_id"],action_type="ANALISIS",
                      release_status="CANDIDATE",product_hash="a"*64,output=output,
                      output_sha256=sha256_bytes(canonical(output)),
                      legal_citations=[{"synthetic":True}],
                      legal_coverage_receipt={"classification":"LEGAL"})
        # Isolate the domain gate; existing suite tests cryptographic citation checks.
        for verifier in (None,lambda request:False):
            guard=FableGuard(legal_semantic_verifier=verifier)
            with patch.object(guard,"validate_legal_citations"), patch.object(guard,"validate_legal_coverage"):
                with self.assertRaises(GateError):
                    guard.validate_output(envelope)
        guard=FableGuard(legal_semantic_verifier=lambda request:True)
        with patch.object(guard,"validate_legal_citations"), patch.object(guard,"validate_legal_coverage"):
            self.assertEqual(guard.validate_output(envelope)["status"],"PASS")
            output["jpl_request"]=dict(self.request,case_id="TEST-JPL-OTHER")
            envelope["output_sha256"]=sha256_bytes(canonical(output))
            with self.assertRaises(GateError):
                guard.validate_output(envelope)
