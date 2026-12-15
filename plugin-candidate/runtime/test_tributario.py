"""551 module vectors and 24 targeted tests, all with synthetic inputs."""
from copy import deepcopy
from datetime import datetime,timedelta,timezone
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import unittest

from fable_runtime import mediation
from fable_runtime.core import FableGuard,GateError,StateStore,canonical,sha256_bytes
from fable_runtime.tributario import (MODULE,SCHEMA,MODULES,CONTROLS,OFFICIAL,compute,
    receipt_payload,checklist,FABLE_TRIBUTARIO_READY_FOR_CASES)
# Independent synthetic fixtures; do not import obsolete insolvency interfaces.
import hashlib
import hmac
KEY = b"tributario-synthetic-reviewer-key-only"
SIGNING = b"tributario-synthetic-signing-key-only"
CITATION_SIGNED = ("citation_id", "proposition", "url", "retrieved_at", "effective_at",
                   "source_sha256", "applicable_at", "effective_until",
                   "temporally_applicable", "source_excerpt")
def sign(data, key=KEY):
    return hmac.new(key, canonical(data), hashlib.sha256).hexdigest()

CASE="TEST-TRIBUTARIO"
TENANT="TEST-TAX-ALPHA"
EVID="EV-TRIBUTARIO-2026-0001"
VALUES={
    "IVA_GENERAL":{"base_clp":1000},
    "IVA_SALDO":{"debit_clp":190,"credit_clp":98,"adjusted_carry_clp":12},
    "BASE_RENTA":{"resultado_clp":-200,"agregados_clp":70,"deducciones_clp":80},
    "CAPITAL_NETO":{"activo_clp":1000,"pasivo_clp":900,"ajustes_clp":-200},
    "DIFERENCIA":{"ledger_clp":500,"register_clp":490},
    "TASA_BASE":{"base_clp":1000,"rate_bps":1000},
    "TRAMOS":{"base_clp":1000,"tramos":[{"to_clp":500,"bps":0},{"to_clp":None,"bps":1000}],"credits_clp":20},
    "IMPUESTO_SALDO":{"base_clp":1000,"rate_bps":2000,"credits_clp":170},
    "DEPRECIACION_LINEAL":{"costo_clp":1200,"residual_clp":200,"vida_meses":20,"meses":5},
    "SALDOS":{"principal_clp":1000,"additions_clp":100,"credits_clp":70},
    "VAN":{"flujos_clp":[-100,110,121],"tasa_bps":1000},
}

def host_source(c):
    return c.get("source_text","").startswith("Fuente sintética")
def host_review(c):
    if c.get("review_scope")==SCHEMA:
        return c["case_id"]==CASE and c["taxpayer_id"]==TENANT
    return host_source(c)

def seal(e):
    e["output_sha256"]=sha256_bytes(canonical(e["output"]))
    for c in e["legal_citations"]:
        p={"reviewer_id":"test-reviewer","source_validated":True,"entailment_reviewed":True}
        c["validation_receipt"]=dict(p,signature=sign(dict(p,**{k:c.get(k) for k in CITATION_SIGNED})))
    r={"reviewer_id":"test-reviewer","classification":"LEGAL","complete_review":True,"all_propositions_supported":True}
    coverage=dict(r,case_id=e["case_id"],output_sha256=e["output_sha256"],citations_sha256=sha256_bytes(canonical(e["legal_citations"])))
    e["legal_coverage_receipt"]=dict(r,signature=sign(coverage))
    receipt={"reviewer_id":"test-reviewer","decision":"REVIEWED_TEST_CANDIDATE"}
    e["tributario_receipt"]=dict(receipt,signature=sign(receipt_payload(e,e["output"]["tributario_review"],receipt)))
    return e

def fixture(module_id):
    now=datetime.now(timezone.utc); cutoff=(now-timedelta(days=2)).isoformat(); period=cutoff[:7]
    row=MODULES[module_id]
    citations=[]
    for family in row.sources:
        source="Fuente sintética sin validez jurídica: "+family
        citations.append(dict(citation_id=family,proposition="Hipótesis sintética",url=OFFICIAL[family],
            retrieved_at=(now-timedelta(minutes=2)).isoformat(),effective_at=(now-timedelta(days=70)).isoformat(),
            effective_until=None,applicable_at=cutoff,temporally_applicable=True,official_locator="TEST-ART",
            source_text=source,source_excerpt=source,source_sha256=sha256_bytes(source.encode())))
    calc=None
    if row.computation:
        values=deepcopy(VALUES[row.computation])
        calc=dict(operation=row.computation,values=values,input_evidence={k:EVID for k in values},result=compute(row.computation,values))
    links=[]
    if row.link:
        links=[dict(source=row.link,case_id=CASE,state_id="TEST-STATE",taxpayer_id=TENANT,period=period,
            reference_id="TEST-PROJECTION",artifact_sha256="d"*64,
            conclusion={"FABLE_FACTURAS":"DOCUMENTARY_CHAIN_COMPLETE","FABLE_CIVIL":"CIVIL_REVIEWED_TEST","FABLE_QUIEBRA":"QUIEBRA_REVIEWED_TEST"}[row.link])]
    facts={k:dict(value=period if k=="periodo" else str(calc["values"]["base_clp"])
               if k=="base_clp" else "Hecho sintético",evidence_id=EVID) for k in row.facts}
    review=dict(module_id=module_id,taxpayer_id=TENANT,period=period,as_of=cutoff,facts=facts,linked_reviews=links,
        computation=calc,citation_ids=[c["citation_id"] for c in citations],controls={k:dict(status="PASS",reason="Revisión sintética",citation_id=citations[0]["citation_id"]) for k in CONTROLS})
    return seal(dict(module=MODULE,final=False,action_type="ANALISIS",case_id=CASE,state_id="TEST-STATE",
                     release_id="TEST-PR39",release_status="CANDIDATE",product_hash="a"*64,author_id="test-author",
                     output={"claims":[],"tributario_review":review},legal_citations=citations,
                     evidence=[dict(evidence_id=EVID,case_id=CASE,taxpayer_id=TENANT,period=period,status="RETRIEVED",
                                    locator="TEST-LOCATOR",source_sha256="b"*64,retrieved_at=(now-timedelta(minutes=2)).isoformat())]))

def guard(review=True):
    return FableGuard(legal_source_verifier=host_source,legal_semantic_verifier=host_review if review else host_source)

VECTORS=("approved_test_draft","missing_fact","blank_fact","missing_evidence","foreign_taxpayer",
         "foreign_period","missing_control","failed_control","unlocated_norm","future_period",
         "future_cutoff","tampered_receipt","scope_changed_after_signature","incorrect_computation",
         "unknown_module","wrong_route","final_not_allowed","no_host_review","mixed_routes")

class ModuleTests(unittest.TestCase):
    def run_vector(self,module,scenario):
        e=fixture(module); q=e["output"]["tributario_review"]; k=MODULES[module].facts[0]; reseal=True
        if scenario=="approved_test_draft":
            self.assertEqual(guard().validate_output(e,KEY)["gates"]["TRIBUTARIO_TEST_REVIEW"],"PASS")
            self.assertFalse(checklist(module)["ready_for_cases"]);return
        if scenario=="missing_fact":
            del q["facts"][k]; expected="TRIBUTARIO_HECHO"
        elif scenario=="blank_fact":
            q["facts"][k]["value"]=""; expected="TRIBUTARIO_EVIDENCIA"
        elif scenario=="missing_evidence":
            q["facts"][k]["evidence_id"]="EV-MISSING-2026-0002"; expected="TRIBUTARIO_EVIDENCIA"
        elif scenario=="foreign_taxpayer":
            e["evidence"][0]["taxpayer_id"]="TEST-TAX-OTHER"; expected="TRIBUTARIO_AISLAMIENTO"
        elif scenario=="foreign_period":
            e["evidence"][0]["period"]="1901-02"; expected="TRIBUTARIO_AISLAMIENTO"
        elif scenario=="missing_control":
            del q["controls"]["respaldo"]; expected="TRIBUTARIO_CONTROL"
        elif scenario=="failed_control":
            q["controls"]["sujeto"]["status"]="FAIL"; expected="TRIBUTARIO_CONTROL"
        elif scenario=="unlocated_norm":
            del e["legal_citations"][0]["official_locator"]; expected="TRIBUTARIO_FUENTE"
        elif scenario=="future_period":
            q["period"]="2999-12"; expected="TRIBUTARIO_VIGENCIA"
        elif scenario=="future_cutoff":
            q["as_of"]=(datetime.now(timezone.utc)+timedelta(days=4)).isoformat(); expected="TRIBUTARIO_VIGENCIA"
        elif scenario=="tampered_receipt":
            e["tributario_receipt"]["signature"]="f"*64; expected="TRIBUTARIO_D06"; reseal=False
        elif scenario=="scope_changed_after_signature":
            e["state_id"]="TEST-DIFFERENT"; expected="TRIBUTARIO_AISLAMIENTO" if q["linked_reviews"] else "TRIBUTARIO_D06"; reseal=False
        elif scenario=="incorrect_computation":
            if q["computation"] is None: q["computation"]={"operation":"UNREVIEWED"}
            else: q["computation"]["result"]["version"]="tampered"
            expected="TRIBUTARIO_CALCULO"
        elif scenario=="unknown_module":
            q["module_id"]="UNREGISTERED"; expected="TRIBUTARIO_MODULO"
        elif scenario=="wrong_route":
            e["module"]="FABLE_CIVIL"; expected="TRIBUTARIO_ESTADO"
        elif scenario=="final_not_allowed":
            e["final"]=True; expected="TRIBUTARIO_ESTADO"
        elif scenario=="no_host_review":
            expected="TRIBUTARIO_D06"
        else:
            e["output"]["quiebra_review"]={}; expected="TRIBUTARIO_AISLAMIENTO"
        if reseal: seal(e)
        with self.assertRaises(GateError) as cm:
            guard(review=scenario!="no_host_review").validate_output(e,KEY)
        self.assertEqual(cm.exception.gate,expected)

def case(module,scenario):
    def test(self):
        self.run_vector(module,scenario)
    return test

for module in MODULES:
    for scenario in VECTORS:
        setattr(ModuleTests,f"test_{module}_{scenario}",case(module,scenario))

def d06(e,reviewer):
    now=time.time()
    p=mediation.POLICY_PATH
    ctx=dict(request_sha256="c"*64,principal_sub="test-tax",nonce="test-tax-nonce",
             policy_version=mediation.Policy.from_json(p).policy_version,policy_sha256=sha256_bytes(p.read_bytes()),
             verifier_version=mediation.VERIFIER_VERSION)
    grant=dict(case_id=CASE,permissions=["LEGAL_VALIDATE"],issued_at=now,expires_at=now+25)
    payload={k:v for k,v in ctx.items() if k!="nonce"}
    payload.update(envelope=e,issued_at=now,expires_at=now+25,memory_authorization=grant)
    return mediation.verify(dict(ctx,token=json.dumps(dict(payload=payload,signature=sign(payload,SIGNING)))),
        SIGNING,KEY,legal_source_verifier=host_source,legal_semantic_verifier=reviewer)

class TargetedTests(unittest.TestCase):
    def test_01_iva_known_base_and_half_rounding(self):
        self.assertEqual(compute("IVA_GENERAL",{"base_clp":1000})["result"],dict(iva_clp=190,total_clp=1190,rate_bps=1900))
        self.assertEqual(compute("IVA_GENERAL",{"base_clp":50})["result"]["iva_clp"],10)
    def test_02_bool_not_integer(self):
        with self.assertRaises(GateError): compute("IVA_GENERAL",{"base_clp":True})
    def test_03_floating_input_not_integer(self):
        with self.assertRaises(GateError): compute("IVA_GENERAL",{"base_clp":10.0})
    def test_04_negative_tax_base_not_allowed_for_iva(self):
        with self.assertRaises(GateError): compute("IVA_GENERAL",{"base_clp":-1})
    def test_05_iva_f29_payment(self):
        self.assertEqual(compute("IVA_SALDO",VALUES["IVA_SALDO"])["result"]["pago_estimado_clp"],80)
    def test_06_iva_f29_carry(self):
        x=dict(VALUES["IVA_SALDO"],credit_clp=200)
        self.assertEqual(compute("IVA_SALDO",x)["result"]["remanente_estimado_clp"],22)
    def test_07_base_renta_negative(self):
        self.assertEqual(compute("BASE_RENTA",VALUES["BASE_RENTA"])["result"]["base_estimada_clp"],-210)
    def test_08_capital_reconciliation(self):
        self.assertEqual(compute("CAPITAL_NETO",VALUES["CAPITAL_NETO"])["result"]["capital_estimado_clp"],-100)
    def test_09_ledger_difference(self):
        self.assertEqual(compute("DIFERENCIA",VALUES["DIFERENCIA"])["result"]["diferencia_clp"],10)
    def test_10_input_hash_is_stable_and_rate_range(self):
        r=compute("TASA_BASE",VALUES["TASA_BASE"])
        self.assertEqual(r,compute("TASA_BASE",dict(reversed(list(VALUES["TASA_BASE"].items())))))
        self.assertEqual(r["result"]["importe_estimado_clp"],100)
        with self.assertRaises(GateError): compute("TASA_BASE",{"base_clp":1000,"rate_bps":10001})
    def test_11_bracket_boundary_and_credit(self):
        v=VALUES["TRAMOS"]
        self.assertEqual(compute("TRAMOS",v)["result"],dict(impuesto_bruto_estimado_clp=50,saldo_estimado_clp=30))
        self.assertEqual(compute("TRAMOS",dict(v,base_clp=500))["result"]["impuesto_bruto_estimado_clp"],0)
    def test_12_malformed_brackets(self):
        v=VALUES["TRAMOS"]
        for rows in [[{"to_clp":3,"bps":0}],[{"to_clp":3,"bps":200},{"to_clp":None,"bps":100}]]:
            with self.subTest(rows=rows),self.assertRaises(GateError): compute("TRAMOS",dict(v,tramos=rows))
    def test_13_income_tax_and_other_balances(self):
        self.assertEqual(compute("IMPUESTO_SALDO",VALUES["IMPUESTO_SALDO"])["result"]["saldo_estimado_clp"],30)
        self.assertEqual(compute("SALDOS",VALUES["SALDOS"])["result"]["saldo_clp"],1030)
    def test_14_linear_depreciation(self):
        self.assertEqual(compute("DEPRECIACION_LINEAL",VALUES["DEPRECIACION_LINEAL"])["result"],
                         dict(depreciacion_acumulada_clp=250,valor_restante_clp=950))
    def test_15_depreciation_not_beyond_life(self):
        with self.assertRaises(GateError): compute("DEPRECIACION_LINEAL",dict(VALUES["DEPRECIACION_LINEAL"],meses=21))
    def test_16_exact_van(self):
        self.assertEqual(compute("VAN",VALUES["VAN"])["result"]["van_estimado_clp"],100)
        self.assertEqual(compute("VAN",{"flujos_clp":[-2,1],"tasa_bps":10000})["result"]["van_estimado_clp"],-2)
    def test_17_d06_runs_canonical_guard(self):
        self.assertFalse(FABLE_TRIBUTARIO_READY_FOR_CASES)
        e=fixture("IVA_DTE")
        self.assertEqual(d06(e,host_review)["legal_decision"]["outcome"],"PASS")
        self.assertEqual(d06(e,host_source)["legal_decision"]["outcome"],"FAIL")
        q=e["output"]["tributario_review"]; q["as_of"]="2026-02-03T00:00:00+00:00"; q["period"]="2026-02"
        e["evidence"][0]["period"]=q["period"]
        for c in e["legal_citations"]:
            c["applicable_at"]=q["as_of"]; c["effective_at"]="2025-12-01T00:00:00+00:00"
        with self.assertRaisesRegex(GateError,"TRIBUTARIO_VIGENCIA"):
            guard().validate_output(seal(e),KEY)
    def test_18_native_links_predicate_and_bound_scope(self):
        for module in ("CAPITAL_PROPIO","CONCURSAL","FACTURAS_RCV"):
            with self.subTest(module=module):
                e=fixture(module); q=e["output"]["tributario_review"]
                self.assertEqual(guard().validate_output(e,KEY)["gates"]["TRIBUTARIO_TEST_REVIEW"],"PASS")
                q["linked_reviews"][0]["taxpayer_id"]="TEST-TAX-OTHER"
                with self.assertRaisesRegex(GateError,"TRIBUTARIO_AISLAMIENTO"): guard().validate_output(seal(e),KEY)
        e=fixture("FACTURAS_RCV");e["output"]["tributario_review"]["linked_reviews"][0]["conclusion"]="DOCUMENTARY_CONFLICT"
        with self.assertRaisesRegex(GateError,"TRIBUTARIO_ENLACE"): guard().validate_output(seal(e),KEY)
    def test_19_persistence_and_two_writers_after_restart(self):
        with tempfile.TemporaryDirectory() as directory:
            db=StateStore(directory); state={"case_id":CASE,"taxpayer_id":TENANT,"module":MODULE}
            self.assertTrue(db.verify_receipt(db.write(CASE,state,None,"initial")))
            code="""import sys
from fable_runtime.core import StateStore,GateError
d=StateStore(sys.argv[1]); case=sys.argv[2]; state=d.read(case)
assert state["taxpayer_id"]=="TEST-TAX-ALPHA"
sys.stdin.readline()
try:
 d.write(case,dict(state,writer=sys.argv[3]),1,sys.argv[3])
 print("PASS")
except GateError as e:
 print(e.gate)
"""
            children=[subprocess.Popen([sys.executable,"-c",code,directory,CASE,str(i)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True) for i in (1,2)]
            try:
                for child in children:
                    child.stdin.write("go\n"); child.stdin.flush()
                self.assertEqual(sorted(child.communicate(timeout=10)[0].strip() for child in children),["CONCURRENCY","PASS"])
                self.assertEqual(StateStore(directory).read(CASE)["logical_revision"],2)
            finally:
                for child in children:
                    if child.poll() is None: child.kill(); child.wait()
    def test_20_backup_readback_and_mutation(self):
        with tempfile.TemporaryDirectory() as directory:
            db=StateStore(directory); ident=dict(case_id=CASE,taxpayer_id=TENANT)
            db.write(CASE,dict(ident,value=100),None,"one")
            receipt=db.write(CASE,dict(ident,value=200),1,"two")
            backup=db.list_backups(CASE)[0]
            self.assertEqual(StateStore(directory).recover(CASE,backup)["value"],100)
            self.assertTrue(db.verify_receipt(receipt))
            Path(receipt["file_id"]).write_bytes(canonical(dict(db.read(CASE),taxpayer_id="TEST-TAX-OTHER")))
            self.assertFalse(db.verify_receipt(receipt))
            with self.assertRaises(GateError): db.recover("TEST-OTHER-TAX",backup)

class RecoveredDesignTests(unittest.TestCase):
    def test_06_civil_code_does_not_replace_inheritance_tax_law(self):
        e = fixture("HERENCIAS_DONACIONES")
        e["legal_citations"][0]["url"] = OFFICIAL["CIVIL"]
        with self.assertRaisesRegex(GateError, "TRIBUTARIO_FUENTE"):
            guard().validate_output(seal(e), KEY)

    def test_07_income_tax_does_not_replace_territorial_tax_law(self):
        e = fixture("INMOBILIARIA")
        e["legal_citations"][0]["url"] = OFFICIAL["RENTA"]
        with self.assertRaisesRegex(GateError, "TRIBUTARIO_FUENTE"):
            guard().validate_output(seal(e), KEY)

    def test_08_financial_comparison_does_not_replace_review_of_economic_substance(self):
        e = fixture("PLANIFICACION_LICITA")
        del e["output"]["tributario_review"]["facts"]["sustancia"]
        with self.assertRaisesRegex(GateError, "TRIBUTARIO_HECHO"):
            guard().validate_output(seal(e), KEY)

    def test_18_audit_requires_linked_native_document_review(self):
        e = fixture("AUDITORIA_TRIBUTARIA")
        e["output"]["tributario_review"]["linked_reviews"].clear()
        with self.assertRaisesRegex(GateError, "TRIBUTARIO_ENLACE"):
            guard().validate_output(seal(e), KEY)

if __name__=="__main__":
    unittest.main()
