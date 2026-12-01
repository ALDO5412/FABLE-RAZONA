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
