"""Synthetic contract, adversarial and integration tests; no real dossiers."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest

from fable_runtime.core import FableGuard, GateError, StateStore, canonical, sha256_bytes
from fable_runtime import mediation
from fable_runtime.quiebra import (
    CONTROLS, DATE_FIELDS, MODULE, MODULES, OFFICIAL_SOURCES, SCHEMA,
    FABLE_QUIEBRA_READY_FOR_CASES, HOST_CHECKS, _review_payload, contrast_axes,
    evaluate_finances, module_checklist
)

KEY = b"quiebra-synthetic-reviewer-key"
SIGNING = b"quiebra-synthetic-signing-key-only"
CITATION_SIGNED = ("citation_id", "proposition", "url", "retrieved_at", "effective_at",
                   "source_sha256", "applicable_at", "effective_until",
                   "temporally_applicable", "source_excerpt")
EVID = "EV-QUIEBRA-2026-0001"
CASE = "TEST-QUIEBRA-LOCAL"

def sign(data, key=KEY):
    return hmac.new(key, canonical(data), hashlib.sha256).hexdigest()

def seal(e):
    e["output_sha256"] = sha256_bytes(canonical(e["output"]))
    for c in e["legal_citations"]:
        r = {"reviewer_id":"test-reviewer", "source_validated":True, "entailment_reviewed":True}
        c["validation_receipt"] = dict(r, signature=sign(dict(r, **{k:c.get(k) for k in CITATION_SIGNED})))
    coverage = {"reviewer_id":"test-reviewer", "classification":"LEGAL",
                "complete_review":True, "all_propositions_supported":True}
    coverage_signed = dict(coverage, case_id=e["case_id"], output_sha256=e["output_sha256"],
                           citations_sha256=sha256_bytes(canonical(e["legal_citations"])))
    e["legal_coverage_receipt"] = dict(coverage, signature=sign(coverage_signed))
    receipt = {"reviewer_id":"test-reviewer", "decision":"REVIEWED_TEST_CANDIDATE"}
    e["quiebra_receipt"] = dict(receipt, signature=sign(_review_payload(e, e["output"]["quiebra_review"], receipt)))
    return e

def fixture(module_id):
    now = datetime.now(timezone.utc)
    applicable = (now - timedelta(days=1)).isoformat()
    sources = []
    for family in MODULES[module_id].sources:
        synopsis = f"Synthetic text fixture only: {family}"
        sources.append(dict(citation_id=family, proposition="Proposición sintética",
                            url=OFFICIAL_SOURCES[family], retrieved_at=(now-timedelta(minutes=1)).isoformat(),
                            effective_at=(now-timedelta(days=70)).isoformat(), effective_until=None,
                            applicable_at=applicable, source_text=synopsis, source_excerpt=synopsis,
                            official_locator="Locator de fixture, no cita real",
                            source_sha256=sha256_bytes(synopsis.encode()), temporally_applicable=True))
    values = {k:(now-timedelta(days=3)).date().isoformat() if k in DATE_FIELDS
              else {"tipo_deudor":"EMPRESA", "tamano_empresa":"MICRO",
                    "activo_realizable":"150", "pasivo":"200", "costos":"25"}.get(k, "Dato sintético")
              for k in MODULES[module_id].facts}
    finance = evaluate_finances({"activo_realizable":150, "pasivo":200, "costos":25}) if module_id == "FINANZAS" else None
    axes = {k:dict(question=f"¿Se cumple {k}?", state="CONFIRMADO",
                   if_yes=dict(decision="PROCEDE", effect=f"La vía de prueba continúa: {k}."),
                   if_no=dict(decision="CAMBIA_VIA", effect=f"Debe contrastarse una vía distinta: {k}."),
                   evidence_ids=[EVID], citation_ids=[sources[0]["citation_id"]], next_step=None)
            for k in contrast_axes(module_id)}
    return seal(dict(case_id=CASE, state_id="TEST-STATE", action_type="ANALISIS",
                     release_status="CANDIDATE", release_id="TEST-MEMORY-V2-PR39",
                     module=MODULE, final=False, product_hash="a"*64, author_id="test-author",
                     output={"claims":[], "quiebra_review":{
                         "module_id":module_id, "as_of":applicable, "finance":finance,
                         "contrast":{"status":"CONTRASTADO_TEST", "axes":axes},
                         "facts":{k:dict(value=v, evidence_id=EVID) for k,v in values.items()},
                         "citation_ids":[c["citation_id"] for c in sources],
                         "controls":{k:dict(status="PASS", reason="Evaluación sintética",
                                            citation_id=sources[0]["citation_id"]) for k in CONTROLS}}},
                     legal_citations=sources,
                     evidence=[dict(evidence_id=EVID, case_id=CASE, locator="L1",
                                    retrieved_at=(now-timedelta(minutes=1)).isoformat(),
                                    status="RETRIEVED", source_sha256="1"*64)]))

def allow_fixture_source(c):
    # Explicitly model a verifier contract in synthetic tests, not an official retrieval.
    return c.get("source_text","").startswith("Synthetic text fixture only: ")

def allow_fixture_review(x):
    if x.get("review_scope") == SCHEMA:
        if x["case_id"] != CASE or x["state_id"] != "TEST-STATE":
            return False
        return {"review_sha256":x["receipt_context"]["review_sha256"],
                "output_sha256":x["receipt_context"]["output_sha256"],
                "axes_reviewed":sorted(x["review"]["contrast"]["axes"]),
                "checks":{name:"PASS" for name in HOST_CHECKS},
                "status":x["review"]["contrast"]["status"]}
    return allow_fixture_source(x)

def guard(host=True):
    return FableGuard(legal_source_verifier=allow_fixture_source,
                      legal_semantic_verifier=allow_fixture_review if host else allow_fixture_source)

VECTORS = (
    "valid_test_review", "missing_module_fact", "empty_fact", "unregistered_evidence",
    "foreign_case_evidence", "future_evidence", "missing_control", "blocking_control",
    "vigencia_not_applicable", "unlinked_control_citation", "missing_source_locator",
    "mismatched_source_date", "expired_source", "duplicate_citation_ids",
    "unknown_module", "wrong_module_route", "missing_review_receipt",
    "tampered_review_receipt", "output_tamper", "unauthorized_final",
    "no_trusted_host", "foreign_case",
)

class ModuleTests(unittest.TestCase):
    def assert_vector(self, module_id, variant):
        e = fixture(module_id)
        q = e["output"]["quiebra_review"]
        k = MODULES[module_id].facts[0]
        reseal = True
        active_guard = guard(host=variant != "no_trusted_host")
        if variant == "valid_test_review":
            self.assertEqual(active_guard.validate_output(e, KEY)["gates"]["QUIEBRA_TEST_REVIEW"], "PASS")
            self.assertFalse(module_checklist(module_id)["ready_for_cases"])
            return
        if variant == "missing_module_fact":
            del q["facts"][k]; expected = "QUIEBRA_HECHO"
        elif variant == "empty_fact":
            q["facts"][k]["value"] = ""; expected = "QUIEBRA_EVIDENCIA"
        elif variant == "unregistered_evidence":
            q["facts"][k]["evidence_id"] = "EV-QUIEBRA-2026-0999"; expected = "QUIEBRA_EVIDENCIA"
        elif variant == "foreign_case_evidence":
            e["evidence"][0]["case_id"] = "TEST-OTHER-CASE"; expected = "CASE_ISOLATION"
        elif variant == "future_evidence":
            e["evidence"][0]["retrieved_at"] = (datetime.now(timezone.utc)+timedelta(days=1)).isoformat(); expected = "QUIEBRA_EVIDENCIA"
        elif variant == "missing_control":
            del q["controls"]["competencia"]; expected = "QUIEBRA_CONTROL"
        elif variant == "blocking_control":
            q["controls"]["legitimacion"]["status"] = "NOT_TESTED"; expected = "QUIEBRA_CONTROL"
        elif variant == "vigencia_not_applicable":
            q["controls"]["vigencia"]["status"] = "NOT_APPLICABLE"; expected = "QUIEBRA_CONTROL"
        elif variant == "unlinked_control_citation":
            q["controls"]["prescripcion"]["citation_id"] = "UNKNOWN"; expected = "QUIEBRA_CONTROL"
        elif variant == "missing_source_locator":
            e["legal_citations"][0].pop("official_locator"); expected = "QUIEBRA_FUENTE"
        elif variant == "mismatched_source_date":
            e["legal_citations"][0]["applicable_at"] = (datetime.now(timezone.utc)-timedelta(days=2)).isoformat(); expected = "QUIEBRA_VIGENCIA"
        elif variant == "expired_source":
            e["legal_citations"][0]["effective_until"] = q["as_of"]; expected = "TEMPORAL_VALIDITY"
        elif variant == "duplicate_citation_ids":
            q["citation_ids"].append(q["citation_ids"][0]); expected = "QUIEBRA_FUENTE"
        elif variant == "unknown_module":
            q["module_id"] = "UNDECLARED"; expected = "QUIEBRA_MODULO"
        elif variant == "wrong_module_route":
            e["module"] = "FABLE_CIVIL"; expected = "QUIEBRA_ESTADO"
        elif variant == "missing_review_receipt":
            del e["quiebra_receipt"]; reseal = False; expected = "QUIEBRA_ESQUEMA"
        elif variant == "tampered_review_receipt":
            e["quiebra_receipt"]["signature"] = "0"*64; reseal = False; expected = "QUIEBRA_D06"
        elif variant == "output_tamper":
            q["controls"]["admisibilidad"]["reason"] = "Alteración"; reseal = False; expected = "OUTPUT_INTEGRITY"
        elif variant == "unauthorized_final":
            e["final"] = True; expected = "QUIEBRA_ESTADO"
        elif variant == "no_trusted_host":
            expected = "QUIEBRA_D06"
        else:
            e["case_id"] = e["evidence"][0]["case_id"] = "SSMN-RE9999-2026"; expected = "QUIEBRA_AISLAMIENTO"
        if reseal:
            seal(e)
        with self.assertRaises(GateError) as caught:
            active_guard.validate_output(e, KEY)
        self.assertEqual(caught.exception.gate, expected)

def vector_test(module_id, variant):
    def run(self):
        self.assert_vector(module_id, variant)
    return run

for module_id in MODULES:
    for variant in VECTORS:
        setattr(ModuleTests, f"test_{module_id}_{variant}", vector_test(module_id, variant))

def verify_d06(e, semantic):
    now=time.time()
    policy=mediation.POLICY_PATH
    ctx = dict(request_sha256="b"*64, principal_sub="quiebra-test", nonce="test-nonce",
               policy_version=mediation.Policy.from_json(policy).policy_version,
               policy_sha256=sha256_bytes(policy.read_bytes()), verifier_version=mediation.VERIFIER_VERSION)
    grant = dict(case_id=CASE, permissions=["LEGAL_VALIDATE"], issued_at=now, expires_at=now+25)
    payload = {k:v for k,v in ctx.items() if k!="nonce"}
    payload.update(envelope=e, issued_at=now, expires_at=now+25, memory_authorization=grant)
    msg=dict(ctx, token=json.dumps(dict(payload=payload,signature=sign(payload,SIGNING))))
    return mediation.verify(msg,SIGNING,KEY,legal_source_verifier=allow_fixture_source,legal_semantic_verifier=semantic)

class CanonicalIntegration(unittest.TestCase):
    def test_d06_and_finance(self):
        e=fixture("FINANZAS")
        self.assertFalse(FABLE_QUIEBRA_READY_FOR_CASES)
        self.assertEqual(evaluate_finances({"activo_realizable":150,"costos":25,"pasivo":200}),
                         {"moneda":"CLP","neto_estimado":125,"brecha_pasivo":75,"cobertura_maxima_ppm":625000})
        material_reviews = []
        def count_material_reviews(payload):
            if payload.get("review_scope") == SCHEMA:
                material_reviews.append(payload["case_id"])
            return allow_fixture_review(payload)
        accepted=verify_d06(e,count_material_reviews)
        self.assertEqual(material_reviews,[CASE])
        self.assertEqual(accepted["legal_decision"]["outcome"],"PASS")
        self.assertEqual(accepted["memory_authorization"]["permissions"],["LEGAL_VALIDATE"])
        self.assertEqual(verify_d06(e,allow_fixture_source)["legal_decision"]["outcome"],"FAIL")
        q=e["output"]["quiebra_review"];q["finance"]["neto_estimado"]=126
        self.assertEqual(verify_d06(seal(e),allow_fixture_review)["legal_decision"]["outcome"],"FAIL")

    def test_persistence_and_restart(self):
        with tempfile.TemporaryDirectory() as d:
            state = StateStore(d)
            e=fixture("PATRIMONIO")
            r=state.write(CASE,{"case_id":CASE,"module":MODULE,"output_sha256":e["output_sha256"]},None,"create")
            read=subprocess.check_output([sys.executable,"-c",
                 "from fable_runtime.core import StateStore; import json,sys; print(json.dumps(StateStore(sys.argv[1]).read(sys.argv[2])))",d,CASE],text=True,timeout=10)
            self.assertEqual(json.loads(read)["output_sha256"],e["output_sha256"])
            self.assertTrue(StateStore(d).verify_receipt(r))

    def test_concurrent_writers(self):
        with tempfile.TemporaryDirectory() as d:
            state=StateStore(d);state.write(CASE,{"case_id":CASE,"module":MODULE},None,"create")
            snippet="""import sys
from fable_runtime.core import StateStore, GateError
sys.stdin.readline()
try:
 StateStore(sys.argv[1]).write(sys.argv[2], {"case_id":sys.argv[2],"writer":sys.argv[3]},1,sys.argv[3])
 print("PASS")
except GateError as e:
 print(e.gate)
"""
            children=[subprocess.Popen([sys.executable,"-c",snippet,d,CASE,str(i)],stdin=subprocess.PIPE,
                        stdout=subprocess.PIPE,text=True) for i in (1,2)]
            try:
                for child in children:
                    child.stdin.write("start\n"); child.stdin.flush()
                results=sorted(child.communicate(timeout=10)[0].strip() for child in children)
                self.assertEqual(results,["CONCURRENCY","PASS"])
                self.assertEqual(state.read(CASE)["logical_revision"],2)
            finally:
                for child in children:
                    if child.poll() is None:
                        child.kill(); child.wait()

    def test_backup_and_tamper(self):
        with tempfile.TemporaryDirectory() as d:
            state=StateStore(d)
            state.write(CASE,{"case_id":CASE,"fact":"original"},None,"one")
            receipt=state.write(CASE,{"case_id":CASE,"fact":"nuevo"},1,"two")
            backup=state.list_backups(CASE)[0]
            self.assertEqual(StateStore(d).recover(CASE,backup)["fact"],"original")
            self.assertTrue(state.verify_receipt(receipt))
            Path(receipt["file_id"]).write_text(json.dumps(dict(state.read(CASE),fact="alterado")))
            self.assertFalse(StateStore(d).verify_receipt(receipt))
            with self.assertRaises(GateError):
                StateStore(d).recover("TEST-OTHER-CASE",backup)

class RecoveredDesignTests(unittest.TestCase):
    def test_fq12_death_date_after_cutoff(self):
        e = fixture("SUCESIONES")
        e["output"]["quiebra_review"]["facts"]["fecha_fallecimiento"]["value"] = "2099-01-01"
        with self.assertRaisesRegex(GateError, "QUIEBRA_FECHA_HECHO"):
            guard().validate_output(seal(e), KEY)

    def test_fq14_civil_source_not_substituted_by_insolvency_source(self):
        e = fixture("EXTINCION")
        c = next(c for c in e["legal_citations"] if c["citation_id"] == "CIVIL")
        c["url"] = OFFICIAL_SOURCES["CONCURSAL"]
        with self.assertRaisesRegex(GateError, "QUIEBRA_FUENTE"):
            guard().validate_output(seal(e), KEY)

    def test_fq17_local_assets_not_inferred_from_foreign_order(self):
        e = fixture("TRANSFRONTERIZA")
        del e["output"]["quiebra_review"]["facts"]["bienes_en_chile"]
        with self.assertRaisesRegex(GateError, "QUIEBRA_HECHO"):
            guard().validate_output(seal(e), KEY)

class ContrastTests(unittest.TestCase):
    def setup_review(self, route="MANDATOS"):
        e = fixture(route)
        return e, e["output"]["quiebra_review"]["contrast"]

    def denied(self, e, expected="QUIEBRA_CONTRASTE", host=allow_fixture_review):
        guard = FableGuard(legal_source_verifier=allow_fixture_source, legal_semantic_verifier=host)
        with self.assertRaises(GateError) as caught:
            guard.validate_output(seal(e), KEY)
        self.assertEqual(caught.exception.gate, expected)

    def test_missing_mandate_payment_cycle(self):
        for axis in ("ciclo_de_pago", "liquidacion_del_mandante_o_mandatario"):
            with self.subTest(axis=axis):
                e, c = self.setup_review()
                del c["axes"][axis]
                self.denied(e)

    def test_unknown_mandate_party_liquidation_requires_conditional_review(self):
        e, c = self.setup_review()
        row = c["axes"]["liquidacion_del_mandante_o_mandatario"]
        row.update(
            question="¿Existe liquidación del mandante o del mandatario relevante para este acto?",
            state="PENDIENTE",
            next_step="Verificar resolución, parte afectada, fecha y acto antes de concluir.",
            if_yes=dict(decision="CAMBIA_ALCANCE", effect="Contrastar facultades y efectos concursales según parte, fecha y acto."),
            if_no=dict(decision="SIN_CAMBIO", effect="Continuar el contraste de los restantes títulos y efectos sin atribuir efectos concursales no probados."))
        self.denied(e)
        c["status"] = "CONDICIONAL"
        self.assertEqual(guard().validate_output(seal(e), KEY)["gates"]["QUIEBRA_TEST_REVIEW"], "PASS")
        self.assertFalse(e["final"])


    def test_pending_cycle_cannot_claim_resolved_contrast(self):
        e, c = self.setup_review()
        c["axes"]["ciclo_de_pago"].update(state="PENDIENTE", next_step="Pedir cartola y fechas de abono.")
        self.denied(e)

    def test_unknown_cycle_can_only_return_conditional(self):
        e, c = self.setup_review()
        c["status"] = "CONDICIONAL"
        c["axes"]["ciclo_de_pago"].update(
            state="PENDIENTE", next_step="Pedir cartola y constancia de recepción.",
            if_yes=dict(decision="CAMBIA_ALCANCE", effect="Examinar cargo posterior al período subsiguiente si se funda en el mandato revocado."),
            if_no=dict(decision="SIN_CAMBIO", effect="No imputar infracción por revocación aún ineficaz en ese período."))
        self.assertEqual(guard().validate_output(seal(e), KEY)["gates"]["QUIEBRA_TEST_REVIEW"], "PASS")
        self.assertFalse(e["final"])

    def test_contradiction_requires_both_evidence_positions(self):
        e, c = self.setup_review()
        c["status"] = "CONDICIONAL"
        c["axes"]["compensacion_u_otro_titulo"].update(state="CONTROVERTIDO", next_step="Pedir asiento y cláusula invocada.")
        self.denied(e)

    def test_change_of_wording_without_material_effect_is_denied(self):
        e, c = self.setup_review()
        row = c["axes"]["deuda_impugnada"]
        row["if_no"]["effect"] = "  " + row["if_yes"]["effect"].upper()
        self.denied(e)

    def test_renegotiation_must_distinguish_two_types_of_notice(self):
        for variable in ("otro_ejecutivo_y_origen_laboral", "notificacion_liquidacion_simplificada"):
            with self.subTest(variable=variable):
                e, c = self.setup_review("RENEGOCIACION")
                del c["axes"][variable]
                self.denied(e)

    def test_unrelated_evidence_not_accepted(self):
        e, c = self.setup_review()
        c["axes"]["tercero_y_buena_fe"]["evidence_ids"] = ["EV-UNREGISTERED"]
        self.denied(e)

    def test_host_must_review_all_axes(self):
        e, _ = self.setup_review()
        def partial(payload):
            result = allow_fixture_review(payload)
            if isinstance(result, dict):
                result["axes_reviewed"] = result["axes_reviewed"][1:]
            return result
        self.denied(e, "QUIEBRA_D06", host=partial)

    def test_generic_boolean_host_cannot_certify_contrast(self):
        e, _ = self.setup_review()
        self.denied(e, "QUIEBRA_D06", host=lambda payload: True)

    def test_host_failure_on_exception_denies_closure(self):
        e, _ = self.setup_review()
        def conflicted(payload):
            result = allow_fixture_review(payload)
            if isinstance(result, dict):
                result["checks"]["excepciones"] = "FAIL"
            return result
        self.denied(e, "QUIEBRA_D06", host=conflicted)

if __name__ == "__main__":
    unittest.main()
