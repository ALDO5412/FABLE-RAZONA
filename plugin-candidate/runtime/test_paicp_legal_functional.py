"""Composed FableGuard synthetic legal contract. No live sources or legal accreditation."""
import hashlib
import hmac
import unittest
from datetime import datetime, timedelta, timezone
from fable_runtime.core import FableGuard, GateError, canonical, sha256_bytes
from fable_runtime.policia import REQUIRED

KEY=b"synthetic-paicp-legal-fixture-not-a-secret"
CASE="TEST-PAICP-LEGAL"
OLD_TEXT="FICTICIO P1. Las dos unidades deben cotejar la entrega A."
NEW_TEXT="FICTICIO P2. La unidad B debe cotejar la entrega A."
PROPOSITION="Para el hecho sintético se debe cotejar la entrega A."
URL="https://www.bcn.cl/paicp-test-fixture"
EVIDENCE="EV-PAICP-2026-0001"
CITATION_FIELDS=("citation_id","proposition","url","retrieved_at","effective_at","source_sha256",
                 "applicable_at","effective_until","temporally_applicable","source_excerpt")

def sign(payload):
    return hmac.new(KEY,canonical(payload),hashlib.sha256).hexdigest()

class PaicpLegalFunctional(unittest.TestCase):
    def setUp(self):
        self.now=datetime.now(timezone.utc).replace(microsecond=0)
        self.cut=(self.now-timedelta(days=30)).isoformat()
        self.old=(self.now-timedelta(days=90)).isoformat()
        self.before=(self.now-timedelta(days=40)).isoformat()
        self.fresh=(self.now-timedelta(minutes=1)).isoformat()
        self.guard=FableGuard(legal_source_verifier=self.review_source,
                             legal_semantic_verifier=self.review_semantics,
                             receipt_verifier=lambda _: False)
        c=dict(citation_id="L1",proposition=PROPOSITION,url=URL,retrieved_at=self.fresh,
               effective_at=self.old,applicable_at=self.before,effective_until=self.cut,
               temporally_applicable=True,source_text=OLD_TEXT,source_excerpt="cotejar la entrega A")
        self.envelope=dict(case_id=CASE,module="FABLE_POLICIA",action_type="ANALISIS",state_id="TEST-PE",
                           release_status="CANDIDATE",product_hash="a"*64,author_id="AUTOR",
                           output={"claims":[dict(epistemic="V",evidence_ids=[EVIDENCE],text=PROPOSITION)],
                                   "policia_review":{k:dict(status="PASS",reason="criterio sintético "+k,
                                                            citation_ids=["L1"]) for k in REQUIRED}},
                           evidence=[dict(evidence_id=EVIDENCE,case_id=CASE,status="ADVERSE_CHECKED",
                                          locator="folio sintético 7",source_sha256="b"*64,
                                          retrieved_at=self.fresh,adverse_checked=True)],
                           legal_citations=[c])

    def review_source(self,c):
        roster={OLD_TEXT:(self.old,self.cut),NEW_TEXT:(self.cut,None)}
        return c["url"]==URL and roster.get(c["source_text"])==(c["effective_at"],c["effective_until"])

    def review_semantics(self,c):
        if c.get("review_scope")=="JPL_PROCEDURAL_ASSESSMENT":
            assessment=c["output"]["policia_review"]
            return (assessment["competencia_material"]["reason"]=="criterio sintético competencia_material"
                    and assessment["competencia_territorial"]["reason"]=="criterio sintético competencia_territorial"
                    and [n["citation_id"] for n in c["citations"]]==["L1"])
        return c["proposition"]==PROPOSITION and c["source_excerpt"]=="cotejar la entrega A"

    def materialize_signatures(self):
        e=self.envelope
        for c in e["legal_citations"]:
            c["source_sha256"]=sha256_bytes(c["source_text"].encode())
            rec=dict(source_validated=True,entailment_reviewed=True,reviewer_id="FUENTE")
            rec["signature"]=sign({**{k:c[k] for k in CITATION_FIELDS},**rec})
            c["validation_receipt"]=rec
        e["output_sha256"]=sha256_bytes(canonical(e["output"]))
        bind=dict(case_id=CASE,output_sha256=e["output_sha256"],
                  citations_sha256=sha256_bytes(canonical(e["legal_citations"])))
        cover=dict(reviewer_id="COBERTURA",classification="LEGAL",complete_review=True,
                   all_propositions_supported=True)
        e["legal_coverage_receipt"]=dict(cover,signature=sign(dict(bind,**cover)))
        e["policia_receipt"]=dict(reviewer_id="PROCEDIMIENTO",
                                  signature=sign(dict(bind,reviewer_id="PROCEDIMIENTO")))

    def passes(self):
        self.materialize_signatures()
        return self.guard.validate_output(self.envelope,KEY)

    def blocked(self,gate):
        with self.assertRaises(GateError) as cm:
            self.passes()
        self.assertEqual(cm.exception.gate,gate)

    def test_old_rule_for_historical_event_not_for_current_date(self):
        r=self.passes()
        self.assertEqual(r["status"],"PASS")
        self.assertEqual(r["gates"]["CITATION"],"PASS")
        self.assertEqual(r["structural_coverage"]["label"],"STRUCTURAL_COVERAGE_NOT_TRUST")

    def test_successor_rule_applies_at_exclusive_transition_boundary(self):
        self.envelope["legal_citations"][0].update(source_text=NEW_TEXT,effective_at=self.cut,
                                                   effective_until=None,applicable_at=self.cut)
        self.assertEqual(self.passes()["status"],"PASS")

    def test_old_rule_expired_at_exact_boundary(self):
        self.envelope["legal_citations"][0]["applicable_at"]=self.cut
        self.blocked("TEMPORAL_VALIDITY")

    def test_new_rule_cannot_be_applied_retroactively(self):
        self.envelope["legal_citations"][0].update(source_text=NEW_TEXT,effective_at=self.cut,
                                                   effective_until=None)
        self.blocked("TEMPORAL_VALIDITY")

    def test_retrieval_after_event_allowed_with_historical_validity(self):
        citation=self.envelope["legal_citations"][0]
        self.assertGreater(citation["retrieved_at"],citation["applicable_at"])
        self.assertEqual(self.passes()["status"],"PASS")

    def test_resigned_quote_not_in_source_is_denied(self):
        self.envelope["legal_citations"][0]["source_excerpt"]="cotejar la entrega B"
        self.blocked("CITATION_ENTAILMENT")

    def test_true_source_quote_does_not_prove_different_assertion(self):
        self.envelope["legal_citations"][0]["proposition"]="La competencia se transfiere por silencio."
        self.blocked("CITATION_ENTAILMENT")

    def test_official_host_does_not_validate_fabricated_source(self):
        self.envelope["legal_citations"][0]["source_text"]="Otra regla ficticia: cotejar la entrega A."
        self.blocked("CITATION_SOURCE")

    def test_competence_fails_if_territorial_ground_not_supported(self):
        self.envelope["output"]["policia_review"]["competencia_territorial"]["reason"]="Distrito ficticio no documentado."
        self.blocked("POLICIA_PROCEDURAL")

    def test_competence_fails_if_citation_missing_for_one_ground(self):
        self.envelope["output"]["policia_review"]["competencia_material"]["citation_ids"]=["L2"]
        self.blocked("POLICIA_PROCEDURAL")

    def test_late_conflict_cannot_be_re_signed_as_verified_fact(self):
        self.envelope["output"]["claims"][0]["contradicted"]=True
        self.blocked("CONTRADICTION")

    def test_cross_case_folio_even_with_valid_legal_packet(self):
        self.envelope["evidence"][0]["case_id"]="TEST-OTHER-CASE"
        self.blocked("CASE_ISOLATION")

    def test_legal_analysis_signature_not_permission_to_issue_cargos(self):
        self.envelope["action_type"]="CARGOS"
        self.blocked("HUMAN_GATE")

    def test_structural_pass_not_persistence_or_definitive_close(self):
        self.envelope["final"]=True
        self.envelope["save_receipt"]={k:self.envelope[k] for k in ("case_id","state_id")}
        self.envelope["save_receipt"].update(status="PASS_READBACK",operation_id="SYNTHETIC-ONLY",
          saved_at=self.fresh,readback_at=self.now.isoformat(),
          output_sha256=sha256_bytes(canonical(self.envelope["output"])))
        self.blocked("PERSISTENCE")

