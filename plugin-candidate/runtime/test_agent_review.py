import unittest
from datetime import datetime, timezone
from fable_runtime.core import FableGuard, GateError, Policy
from fable_runtime.agent_review import review_synthetic

class AgentReviewTests(unittest.TestCase):
    def setUp(self):
        self.case="TEST-CASE-0001"
        self.evidence=[{"evidence_id":"EV-TEST-0001-0001","case_id":self.case,"status":"ADVERSE_CHECKED","locator":"fixture","source_sha256":"a"*64,"retrieved_at":datetime.now(timezone.utc).isoformat(),"adverse_checked":True}]
        self.output={"claims":[{"epistemic":"V","evidence_ids":["EV-TEST-0001-0001"],"source_id":"fixture","path":"fixture","source_sha256":"a"*64,"retrieved_in_session":True}]}
        self.guard=FableGuard(Policy(require_source_metadata_for_v=True,require_same_session_source_for_v=True))
    def run_review(self):
        return review_synthetic(self.case,self.evidence,self.output,self.guard)
    def test_preliminary_never_authorizes(self):
        result=self.run_review()
        self.assertEqual(result["status"],"VALIDATION_PENDING")
        self.assertFalse(result["execution_authorized"])
        self.assertFalse(result["ready_for_cases"])
        self.assertTrue(result["requires_d06"])
        self.assertTrue(result["requires_human_gate"])
        self.assertEqual(len(result["input_sha256"]),64)
    def test_cross_case(self):
        self.evidence[0]["case_id"]="TEST-CASE-0002"
        with self.assertRaises(GateError): self.run_review()
    def test_real_case(self):
        self.case="REAL-CASE-0001"
        with self.assertRaises(GateError): self.run_review()
    def test_duplicate_evidence(self):
        self.evidence*=2
        with self.assertRaises(GateError): self.run_review()
    def test_unverified_claim(self):
        self.output["claims"][0]["evidence_ids"]=[]
        with self.assertRaises(GateError): self.run_review()
    def test_contradiction(self):
        self.output["claims"][0]["contradicted"]=True
        with self.assertRaises(GateError): self.run_review()
    def test_missing_metadata(self):
        del self.output["claims"][0]["path"]
        with self.assertRaises(GateError): self.run_review()
    def test_no_session_retrieval(self):
        self.output["claims"][0]["retrieved_in_session"]=False
        with self.assertRaises(GateError): self.run_review()
    def test_inference_without_chain(self):
        self.output["claims"][0]["epistemic"]="I"
        with self.assertRaises(GateError): self.run_review()
    def test_forged_approval(self):
        self.output["approved"]=True
        with self.assertRaises(GateError): self.run_review()
    def test_guard_required(self):
        self.guard=None
        with self.assertRaises(GateError): self.run_review()
    def test_empty_claims(self):
        self.output={"claims":[]}
        with self.assertRaises(GateError): self.run_review()

if __name__=="__main__": unittest.main()
