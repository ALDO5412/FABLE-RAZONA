import unittest

from strategy_fixture import strategy_fixture
from test_quiebra import fixture, guard, seal, KEY, verify_d06, allow_fixture_review
from test_tributario import fixture as tax_fixture, guard as tax_guard
from fable_runtime.core import FableGuard, GateError, canonical, sha256_bytes

class StrategyTests(unittest.TestCase):
    def check(self, change):
        e = fixture("SUCESIONES")
        change(e["output"]["strategy"])
        with self.assertRaisesRegex(GateError, "STRATEGY"):
            guard().validate_output(seal(e), KEY)

    def test_shared_quiebra_and_tributario(self):
        for engine, e in ((guard(), fixture("SUCESIONES")), (tax_guard(), tax_fixture("HERENCIAS_DONACIONES"))):
            self.assertEqual(engine.validate_output(e, KEY)["gates"]["STRATEGY_REVIEW"], "PASS")

    def test_missing_strategy_d06_denies(self):
        e = fixture("SUCESIONES")
        del e["output"]["strategy"]
        result = verify_d06(seal(e), allow_fixture_review)
        self.assertEqual(result["legal_decision"]["outcome"], "FAIL")

    def test_duplicate_alternative(self):
        self.check(lambda s:s["alternatives"][1].update(action="  COTEJAR la constancia "))

    def test_one_alternative(self):
        self.check(lambda s:s["alternatives"].pop())

    def test_unknown_choice(self):
        self.check(lambda s:s["chosen"].update(id="C"))

    def test_no_objection(self):
        self.check(lambda s:s["objection"].update(argument=" "))

    def test_no_fallback(self):
        self.check(lambda s:s["fallback"].update(action=s["next_action"]))

    def test_invalid_evidence_reference(self):
        self.check(lambda s:s.update(evidence_ids=["EV-OTHER-2026-9876"]))

    def test_invalid_norm_reference(self):
        self.check(lambda s:s.update(citation_ids=["UNKNOWN"]))

    def test_unknown_deadline_cannot_invent_date(self):
        self.check(lambda s:s["deadline"].update(at="2026-01-01T00:00:00Z"))

    def test_no_material_review_d06_denies(self):
        e = fixture("SUCESIONES")
        def review(record):
            return record.get("review_scope") != "FABLE_STRATEGY_V1" and allow_fixture_review(record)
        self.assertEqual(verify_d06(e, review)["legal_decision"]["outcome"],"FAIL")

    def test_get_evidence_requires_named_fact(self):
        self.check(lambda s:s.update(missing_fact=None))

    def test_recommendation_requires_basis_and_known_deadline_status(self):
        e=fixture("SUCESIONES")
        s=e["output"]["strategy"]
        s.update(mode="RECOMMEND",missing_fact=None,evidence_ids=[e["evidence"][0]["evidence_id"]],citation_ids=["CONCURSAL"])
        with self.assertRaisesRegex(GateError,"STRATEGY"):
            guard().validate_output(seal(e),KEY)
        s["deadline"].update(status="NOT_APPLICABLE",basis="Revisión preliminar: no se recomienda actuación con plazo")
        self.assertEqual(guard().validate_output(seal(e),KEY)["gates"]["STRATEGY_REVIEW"],"PASS")

    def test_change_after_signature_is_rejected(self):
        e = fixture("SUCESIONES")
        e["output"]["strategy"]["objective"]="Otro objetivo"
        with self.assertRaisesRegex(GateError,"OUTPUT_INTEGRITY"):
            guard().validate_output(e,KEY)

    def test_empty_technical_envelope_remains_compatible(self):
        out={"claims":[]}
        e=dict(case_id="TEST-TECHNICAL",action_type="ANALISIS",release_status="CANDIDATE",
            product_hash="a"*64,output=out,output_sha256=sha256_bytes(canonical(out)))
        self.assertNotIn("STRATEGY_REVIEW",FableGuard().validate_output(e)["gates"])
