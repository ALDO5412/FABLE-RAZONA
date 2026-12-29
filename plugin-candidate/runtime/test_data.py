import unittest
from fable_runtime.data import DataAdapter, calculate, CAPABILITIES
from fable_runtime.core import GateError, canonical, sha256_bytes

class DataTests(unittest.TestCase):
    def setUp(self):
        self.case="TEST-DATA"
        self.source={"case_id":self.case,"evidence_id":"EV-DATA-2026-0001",
                     "values":["0.1","0.2"],"version":"1","locator":"fixture"}
        self.source["sha256"]=sha256_bytes(canonical(self.source["values"]))
    def adapter(self, allow=True):
        return DataAdapter(lambda c,e:self.source,lambda c,m,e:allow)
    def run_adapter(self, adapter, capability="DATA-01"):
        return adapter.execute(self.case,capability,self.source["evidence_id"],"sum","CLP")
    def test_sum(self):
        self.assertEqual(self.run_adapter(self.adapter())["result"]["value"],"0.3")
    def test_registry(self):
        self.assertEqual(len(CAPABILITIES),16)
    def test_denied(self):
        with self.assertRaises(GateError): self.run_adapter(self.adapter(False))
    def test_cross_case(self):
        self.source["case_id"]="TEST-OTHER"
        with self.assertRaises(GateError): self.run_adapter(self.adapter())
    def test_hash(self):
        self.source["values"]=["99"]
        with self.assertRaises(GateError): self.run_adapter(self.adapter())
    def test_unavailable(self):
        with self.assertRaises(GateError): self.run_adapter(self.adapter(),"DATA-09")
    def test_div_zero(self):
        with self.assertRaises(GateError): calculate("ratio",["1","0"])
    def test_quality(self):
        self.assertEqual(calculate("quality",[None,"a","a"])["duplicate_values"],1)
    def test_candidate(self):
        self.assertEqual(self.run_adapter(self.adapter())["status"],"CANDIDATE_UNVERIFIED")
if __name__=="__main__": unittest.main()
