"""Synthetic test fixtures; never evidence, official retrieval or remote D06."""
from datetime import date, datetime, timedelta, timezone
import hashlib
import hmac
import unittest
from zoneinfo import ZoneInfo

from fable_runtime.core import FableGuard, GateError, canonical, sha256_bytes
from fable_runtime.electrico import (
    MODULE, SCHEMA, ROUTES, SOURCES, CONTROLS, arithmetic, checklist, receipt_payload,
)
from strategy_fixture import strategy_fixture

KEY = b"electrico-synthetic-test-only"
CASE = "TEST-ELECTRICO-LOCAL"
EVID = "EV-ELECTRICO-2026-0001"
SIGNED_CITATION = ("citation_id", "proposition", "url", "retrieved_at", "effective_at",
                   "source_sha256", "applicable_at", "effective_until",
                   "temporally_applicable", "source_excerpt")

def sign(payload):
    return hmac.new(KEY, canonical(payload), hashlib.sha256).hexdigest()

def seal(e):
    e["output_sha256"] = sha256_bytes(canonical(e["output"]))
    for c in e["legal_citations"]:
        r = dict(reviewer_id="test-reviewer", source_validated=True, entailment_reviewed=True)
        c["validation_receipt"] = dict(r, signature=sign(dict(r, **{k:c.get(k) for k in SIGNED_CITATION})))
    r = dict(reviewer_id="test-reviewer", classification="LEGAL",
             complete_review=True, all_propositions_supported=True)
    e["legal_coverage_receipt"] = dict(r, signature=sign(dict(
        r, case_id=e["case_id"], output_sha256=e["output_sha256"],
        citations_sha256=sha256_bytes(canonical(e["legal_citations"])))))
    r = dict(reviewer_id="test-reviewer", decision="REVIEWED_TEST_CANDIDATE")
    e["electrico_receipt"] = dict(r, signature=sign(receipt_payload(e, r)))
    return e

def fixture(route):
    now = datetime.now(timezone.utc)
    applicable = now - timedelta(days=2)
    local = applicable.astimezone(ZoneInfo("America/Santiago")).date()
    citations = []
    for family in ROUTES[route].sources:
        source = f"Synthetic source only: {family}"
        citations.append(dict(citation_id=family, proposition="Proposición sintética", url=SOURCES[family],
            retrieved_at=(now-timedelta(minutes=1)).isoformat(), effective_at=(now-timedelta(days=100)).isoformat(),
            applicable_at=applicable.isoformat(), effective_until=None, temporally_applicable=True,
            source_text=source, source_excerpt=source, source_sha256=sha256_bytes(source.encode()),
            official_locator="Localizador sintético, no jurídicamente válido"))
    defaults = dict(cargos_clp="38000", abonos_clp="5000", total_clp="34300",
                    lectura_anterior_wh="90000", lectura_actual_wh="120000", tipo_lectura="REAL",
                    continuidad_equipo="CONFIRMADA", ingreso_distribuidora=(local-timedelta(days=17)).isoformat(),
                    estado_respuesta="SIN_RESPUESTA_ACREDITADA", recepcion_respuesta="ND")
    facts = {k:defaults.get(k,"Dato sintético verificado por fixture") for k in ROUTES[route].facts}
    review = dict(route=route, as_of=applicable.isoformat(),
                  facts={k:dict(value=v,evidence_id=EVID) for k,v in facts.items()},
                  citation_ids=[c["citation_id"] for c in citations], controls={
                      k:dict(status="PASS", reason="Evaluación sintética", citation_id=citations[0]["citation_id"])
                      for k in CONTROLS}, arithmetic=arithmetic(route, facts, local))
    return seal(dict(case_id=CASE, state_id="TEST-STATE-ELECTRICO", release_id="TEST-MEMORY-V2-PR39",
                     action_type="ANALISIS", release_status="CANDIDATE", author_id="test-author",
                     module=MODULE, final=False, product_hash="a"*64, legal_citations=citations,
                     output=dict(claims=[], strategy=strategy_fixture(), electrico_review=review),
                     evidence=[dict(evidence_id=EVID, case_id=CASE, status="RETRIEVED", locator="row 1",
                                   source_sha256="b"*64, retrieved_at=(now-timedelta(minutes=1)).isoformat())]))

def source(x):
    return x.get("source_text", "").startswith("Synthetic source only:")

def host(x):
    if x.get("review_scope") in {SCHEMA, "FABLE_STRATEGY_V1"}:
        return x.get("case_id") == CASE
    return source(x)

def guard(semantic=host):
    return FableGuard(legal_source_verifier=source, legal_semantic_verifier=semantic)

class Vectors(unittest.TestCase):
    def vector(self, route, variant):
        e = fixture(route)
        q = e["output"]["electrico_review"]
        f = next(iter(q["facts"]))
        c = e["legal_citations"][0]
        local = guard()
        reseal = True
        if variant == "accepted":
            self.assertEqual(local.validate_output(e, KEY)["gates"]["ELECTRICO_TEST_REVIEW"], "PASS")
            self.assertFalse(checklist(route)["ready_for_cases"])
            return
        elif variant == "foreign_evidence":
            e["evidence"][0]["case_id"] = "TEST-ELECTRICO-OTRO"; code = "CASE_ISOLATION"
        elif variant == "foreign_evidence_id":
            q["facts"][f]["evidence_id"] = "EV-ELECTRICO-2026-0002"; code = "ELECTRICO_EVIDENCIA"
        elif variant == "missing_fact":
            del q["facts"][f]; code = "ELECTRICO_HECHO"
        elif variant == "empty_fact":
            q["facts"][f]["value"] = "   "; code = "ELECTRICO_HECHO"
        elif variant == "missing_control":
            del q["controls"]["plazo"]; code = "ELECTRICO_CONTROL"
        elif variant == "outstanding_control":
            q["controls"]["plazo"]["status"] = "NOT_TESTED"; code = "ELECTRICO_CONTROL"
        elif variant == "waived_vigencia":
            q["controls"]["vigencia"]["status"] = "NOT_APPLICABLE"; code = "ELECTRICO_CONTROL"
        elif variant == "unknown_citation":
            q["controls"]["vigencia"]["citation_id"] = "UNKNOWN"; code = "ELECTRICO_CONTROL"
        elif variant == "missing_locator":
            del c["official_locator"]; code = "ELECTRICO_FUENTE"
        elif variant == "wrong_bcn_norm":
            c["url"] = "https://www.bcn.cl/leychile/navegar?idNorma=1058072"; code = "ELECTRICO_FUENTE"
        elif variant == "repeated_query":
            c["url"] += "&idNorma=258171"; code = "ELECTRICO_FUENTE"
        elif variant == "lookalike_url":
            c["url"] = "https://www.sec.cl.example.org/"; code = "CITATION_SOURCE"
        elif variant == "missing_family":
            e["legal_citations"].pop(); q["citation_ids"].pop(); code = "ELECTRICO_FUENTE"
        elif variant == "duplicate_citation":
            e["legal_citations"].append(dict(c)); code = "ELECTRICO_FUENTE"
        elif variant == "wrong_date":
            c["applicable_at"] = datetime.now(timezone.utc).isoformat(); code = "ELECTRICO_VIGENCIA"
        elif variant == "expired_citation":
            c["effective_until"] = c["applicable_at"]; code = "TEMPORAL_VALIDITY"
        elif variant == "math_changed":
            q["arithmetic"] = {"impuesto":0}; code = "ELECTRICO_CALCULO"
        elif variant == "mixed_module":
            e["output"]["tributario_review"] = {}; code = "ELECTRICO_AISLAMIENTO"
        elif variant == "wrong_route":
            q["route"] = "UNKNOWN"; code = "ELECTRICO_MODULO"
        elif variant == "final":
            e["final"] = True; code = "ELECTRICO_ESTADO"
        elif variant == "real_exp":
            e["case_id"] = e["evidence"][0]["case_id"] = "AGENCIA-RE123-2026"; code = "ELECTRICO_AISLAMIENTO"
        elif variant == "signature":
            e["electrico_receipt"]["signature"] = "f"*64; code = "ELECTRICO_D06"; reseal = False
        elif variant == "replayed_state":
            e["state_id"] = "TEST-DIFFERENT"; code = "ELECTRICO_D06"; reseal = False
        elif variant == "replayed_evidence":
            e["evidence"][0]["locator"] = "alternate row"; code = "ELECTRICO_D06"; reseal = False
        elif variant == "host_denies":
            code = "ELECTRICO_D06"; local = guard(source)
        elif variant == "strategy_missing":
            del e["output"]["strategy"]; code = "ELECTRICO_ESQUEMA"
        else:
            self.fail(variant)
        if reseal:
            seal(e)
        with self.assertRaises(GateError) as error:
            local.validate_output(e, KEY)
        self.assertEqual(error.exception.gate, code)

VARIANTS = ("accepted foreign_evidence foreign_evidence_id missing_fact empty_fact missing_control "
            "outstanding_control waived_vigencia unknown_citation missing_locator wrong_bcn_norm "
            "repeated_query lookalike_url missing_family duplicate_citation wrong_date expired_citation "
            "math_changed mixed_module wrong_route final real_exp signature replayed_state replayed_evidence "
            "host_denies strategy_missing").split()
def bind(route, variant):
    return lambda self: self.vector(route, variant)

for route_id in ROUTES:
    for vector_id in VARIANTS:
        setattr(Vectors, f"test_{route_id}_{vector_id}", bind(route_id, vector_id))

class Arithmetic(unittest.TestCase):
    def test_invoice_diff(self):
        self.assertEqual(arithmetic("BOLETA", dict(cargos_clp="38000",abonos_clp="5000",total_clp="34300"))
                         ["diferencia_total_menos_subtotal"], 1300)

    def test_invalid_numbers(self):
        for value in (False, 1, "00", "-0", "-1", "1.0", "1,0", " 1", "٠", "9999999999999"):
            with self.subTest(value=value), self.assertRaises(GateError):
                arithmetic("BOLETA", dict(cargos_clp=value,abonos_clp="0",total_clp="0"))

    def test_meter(self):
        facts = dict(lectura_anterior_wh="90000", lectura_actual_wh="120000", tipo_lectura="REAL",continuidad_equipo="CONFIRMADA")
        self.assertEqual(arithmetic("MEDIDOR", facts)["diferencia_lecturas_reales"], 30000)
        for change in (dict(tipo_lectura="ESTIMADA"),dict(continuidad_equipo="NO_CONFIRMADA"),dict(lectura_actual_wh="5")):
            with self.subTest(change=change):
                self.assertIsNone(arithmetic("MEDIDOR", dict(facts, **change))["diferencia_lecturas_reales"])

    def test_calendar_not_legal_deadline(self):
        facts = dict(ingreso_distribuidora="2026-02-27", estado_respuesta="RECIBIDA", recepcion_respuesta="2026-03-03")
        result = arithmetic("ESCALAMIENTO", facts, date(2026,4,1))
        self.assertEqual(result["diferencia"], 4)
        self.assertIs(result["vencimiento_legal_determinado"], False)
        self.assertIsNone(arithmetic("ESCALAMIENTO", dict(facts,ingreso_distribuidora="ND"), date(2026,4,1))["diferencia"])
        for change in (dict(recepcion_respuesta="2026-02-26"),dict(recepcion_respuesta="2026-04-02"),
                       dict(recepcion_respuesta="2026-02-30"),dict(recepcion_respuesta="ND"),dict(estado_respuesta="ND")):
            with self.subTest(change=change), self.assertRaises(GateError):
                arithmetic("ESCALAMIENTO", dict(facts, **change), date(2026,4,1))

    def test_catalog_does_not_accept_unk(self):
        with self.assertRaises(GateError):
            checklist("INEXISTENTE")
