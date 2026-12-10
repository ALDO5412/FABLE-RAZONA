import unittest
from copy import deepcopy
from random import Random
from unittest.mock import patch
from z3_temporal import CONTRACT,negative_cycle,run,typed

S="TEST-FABLE-FORMAL"
def edge(id,x,y,n):
    return {"id":id,"later":x,"earlier":y,"max_ticks":n}
def sample():
    return {"contract":CONTRACT,"scope":S,"events":["A","B","C","D"],"constraints":[
        edge("A-B","A","B",-1),edge("B-C","B","C",-1),edge("NOISE","D","A",999)]}

class TestFormal(unittest.TestCase):
    def test_consistent_is_never_a_verified_fact(self):
        r=run(sample(),S,enabled=True)
        self.assertEqual(r["status"],"CONSISTENT_MODEL")
        self.assertFalse(r["verified_evidence"])
        self.assertFalse(r["canonical_writes"])
    def test_three_premise_conflict_no_pairwise_opposite(self):
        p=sample();p["constraints"].append(edge("C-A","C","A",1))
        r=run(p,S,enabled=True)
        self.assertEqual(r["status"],"INCONSISTENT_MODEL")
        self.assertEqual(r["inconsistent_constraint_ids"],["A-B","B-C","C-A"])
        for i in range(3):
            q=deepcopy(p);q["constraints"].remove(next(x for x in q["constraints"] if x["id"]==r["inconsistent_constraint_ids"][i]))
            self.assertEqual(run(q,S,enabled=True)["status"],"CONSISTENT_MODEL")
    def test_no_claim_when_budget_runs_out(self):
        r=run(sample(),S,enabled=True,rlimit=1)
        self.assertEqual(r["status"],"UNKNOWN")
        self.assertEqual(r["inconsistent_constraint_ids"],[])
    def test_disabled_no_solver(self):
        with patch("builtins.__import__",side_effect=AssertionError):
            self.assertEqual(run(sample(),S)["status"],"DISABLED")
    def test_wrong_scope(self):
        with self.assertRaisesRegex(ValueError,"AUX_TEMPORAL_INVALID"):
            run(sample(),"TEST-WRONG",enabled=True)
    def test_no_smt_text_from_document(self):
        p=sample();p["constraints"][0]["max_ticks"]="(check-sat)"
        with self.assertRaisesRegex(ValueError,"AUX_TEMPORAL_INVALID"):
            run(p,S,enabled=True)
    def test_original_order_does_not_change_digest(self):
        p=sample();q=deepcopy(p);q["events"].reverse();q["constraints"].reverse()
        self.assertEqual(run(p,S,enabled=True),run(q,S,enabled=True))
    def test_generated_differential_cases_against_independent_oracle(self):
        rng=Random(20261210)
        for j in range(32):
            p=sample()
            p["constraints"]=[edge("R"+str(k),rng.choice(p["events"]),rng.choice(p["events"]),rng.randrange(-4,5)) for k in range(1+j%8)]
            with self.subTest(j=j):
                n,c=typed(p,S)
                r=run(p,S,enabled=True)
                self.assertEqual(r["status"],"INCONSISTENT_MODEL" if negative_cycle(n,c) else "CONSISTENT_MODEL")
