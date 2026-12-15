import copy
import hashlib
import hmac
import unittest
from fable_runtime.core import canonical, sha256_bytes, GateError
from fable_runtime.policia import REQUIRED, validate_policia

class PoliciaTest(unittest.TestCase):
    def setUp(self):
        self.key = b"synthetic-test-key-not-for-production"
        self.e = {"case_id":"TEST-POLICIA", "author_id":"author",
                  "output":{"policia_review":{k:{"status":"PASS","reason":"synthetic","citation_ids":["C1"]} for k in REQUIRED}},
                  "legal_citations":[{"citation_id":"C1"}]}
        self.sign()
    def sign(self):
        p = {"case_id":self.e["case_id"],"output_sha256":sha256_bytes(canonical(self.e["output"])),
             "citations_sha256":sha256_bytes(canonical(self.e["legal_citations"])), "reviewer_id":"reviewer"}
        self.e["policia_receipt"] = {"reviewer_id":"reviewer","signature":hmac.new(self.key,canonical(p),hashlib.sha256).hexdigest()}
    def test_positive_structural_only(self):
        self.assertEqual(validate_policia(self.e,self.key,lambda _:True)["scope"],"SYNTHETIC_CANDIDATE_ONLY")
    def test_missing_host(self):
        with self.assertRaises(GateError): validate_policia(self.e,self.key)
    def test_host_denial(self):
        with self.assertRaises(GateError): validate_policia(self.e,self.key,lambda _:False)
    def test_each_missing_control(self):
        original=copy.deepcopy(self.e)
        for k in REQUIRED:
            with self.subTest(k=k):
                self.e=copy.deepcopy(original)
                del self.e["output"]["policia_review"][k]
                self.sign()
                with self.assertRaises(GateError): validate_policia(self.e,self.key,lambda _:True)
    def test_each_unresolved_control(self):
        original=copy.deepcopy(self.e)
        for k in REQUIRED:
            with self.subTest(k=k):
                self.e=copy.deepcopy(original)
                self.e["output"]["policia_review"][k]["status"]="ND"
                self.sign()
                with self.assertRaises(GateError): validate_policia(self.e,self.key,lambda _:True)
    def test_tamper(self):
        self.e["output"]["policia_review"]["prescripcion"]["reason"]="changed"
        with self.assertRaises(GateError): validate_policia(self.e,self.key,lambda _:True)
    def test_real_case(self):
        self.e["case_id"]="JPL-RE1-2026"
        self.sign()
        with self.assertRaises(GateError): validate_policia(self.e,self.key,lambda _:True)
    def test_unbound_citation(self):
        self.e["output"]["policia_review"]["prescripcion"]["citation_ids"]=["C2"]
        self.sign()
        with self.assertRaises(GateError): validate_policia(self.e,self.key,lambda _:True)
