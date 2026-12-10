import copy
import hashlib
import hmac
import unittest
from fable_runtime.core import GateError, canonical, sha256_bytes
from fable_runtime.quiebra import MODULES, validate_quiebra

class QuiebraTest(unittest.TestCase):
    def setUp(self):
        self.key=b"synthetic-test-key-not-for-production"
        self.e={"case_id":"TEST-QUIEBRA","module":"FABLE_QUIEBRA","action_type":"ANALISIS",
                "author_id":"author","final":False,"legal_citations":[{"citation_id":"C1"}],
                "evidence":[{"evidence_id":"E1","case_id":"TEST-QUIEBRA"}],
                "output":{"quiebra_review":{k:{"status":"SUPPORTED","reason":"synthetic fixture",
                    "citation_ids":["C1"],"evidence_ids":["E1"]} for k in MODULES}}}
        self.sign()
    def sign(self):
        e=self.e
        p={"scope":"QUIEBRA_V1","case_id":e["case_id"],"module":e["module"],
           "action_type":e["action_type"],"final":bool(e.get("final")),
           "output_sha256":sha256_bytes(canonical(e["output"])),
           "citations_sha256":sha256_bytes(canonical(e["legal_citations"])),
           "evidence_sha256":sha256_bytes(canonical(e["evidence"])),"reviewer_id":"reviewer"}
        e["quiebra_receipt"]={"reviewer_id":"reviewer","signature":hmac.new(self.key,canonical(p),hashlib.sha256).hexdigest()}
    def check(self,host=None):
        return validate_quiebra(self.e,self.key,host)
    def test_structural_fixture(self):
        self.assertEqual(self.check(lambda _:True)["scope"],"SYNTHETIC_CANDIDATE_ONLY")
    def test_no_host(self):
        with self.assertRaises(GateError): self.check()
    def test_denial(self):
        with self.assertRaises(GateError): self.check(lambda _:False)
    def test_full_content(self):
        def inspect(request):
            self.assertEqual(request["output"],self.e["output"])
            self.assertEqual(request["evidence"],self.e["evidence"])
            self.assertEqual(request["citations"],self.e["legal_citations"])
            return True
        self.check(inspect)
    def test_real_case(self):
        self.e["case_id"]="REAL-RE1-2026"; self.sign()
        with self.assertRaises(GateError): self.check(lambda _:True)
    def test_author_reviewer(self):
        self.e["author_id"]="reviewer"
        with self.assertRaises(GateError): self.check(lambda _:True)
    def test_tamper(self):
        self.e["output"]["quiebra_review"]["Q01"]["reason"]="altered"
        with self.assertRaises(GateError): self.check(lambda _:True)
    def test_domain_matrix(self):
        original=copy.deepcopy(self.e)
        mutations=[
            lambda d,k:d.pop(k),
            lambda d,k:d[k].update(status="INVALID"),
            lambda d,k:d[k].update(reason=" "),
            lambda d,k:d[k].update(citation_ids=[]),
            lambda d,k:d[k].update(evidence_ids=[]),
            lambda d,k:d[k].update(citation_ids=["OTHER"]),
            lambda d,k:d[k].update(evidence_ids=["OTHER"]),
            lambda d,k:d[k].update(citation_ids=["C1","C1"]),
            lambda d,k:d[k].update(evidence_ids=["E1","E1"]),
            lambda d,k:d[k].update(reason=123),
            lambda d,k:d[k].update(status=None),
            lambda d,k:d[k].update(extra=True),
        ]
        for k in MODULES:
            for i,mutate in enumerate(mutations):
                with self.subTest(domain=k,mutation=i):
                    self.e=copy.deepcopy(original)
                    mutate(self.e["output"]["quiebra_review"],k); self.sign()
                    with self.assertRaises(GateError): self.check(lambda _:True)
            with self.subTest(domain=k,mutation="unresolved final"):
                self.e=copy.deepcopy(original); self.e["final"]=True
                self.e["output"]["quiebra_review"][k]["status"]="UNRESOLVED"; self.sign()
                with self.assertRaises(GateError): self.check(lambda _:True)
