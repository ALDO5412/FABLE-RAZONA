import copy
import hashlib
import hmac
import unittest
from datetime import datetime, timedelta, timezone
from fable_runtime.core import FableGuard, GateError, canonical, sha256_bytes

KEY = b"synthetic-test-only"
FIELDS = ("citation_id","proposition","url","retrieved_at","effective_at","source_sha256","applicable_at","effective_until","temporally_applicable","source_excerpt")

class LegalAdversarial(unittest.TestCase):
    def setUp(self):
        self.guard = FableGuard(legal_source_verifier=lambda c: True, legal_semantic_verifier=lambda c: True)
        now = datetime.now(timezone.utc)
        self.c = dict(citation_id="SYNTHETIC", proposition="Synthetic proposition", url="https://www.bcn.cl/synthetic-fixture", retrieved_at=(now-timedelta(minutes=1)).isoformat(), effective_at=(now-timedelta(days=30)).isoformat(), applicable_at=now.isoformat(), effective_until=None, temporally_applicable=True, source_text="Synthetic fixture, not actual law", source_excerpt="Synthetic fixture")
        self.c["source_sha256"] = sha256_bytes(self.c["source_text"].encode())
        self.sign(self.c)

    def sign(self,c):
        r=dict(source_validated=True, entailment_reviewed=True, reviewer_id="synthetic-reviewer")
        payload={k:c.get(k) for k in FIELDS}
        payload.update(r)
        r["signature"]=hmac.new(KEY,canonical(payload),hashlib.sha256).hexdigest()
        c["validation_receipt"]=r

    def test_positive_structural_only(self):
        self.guard.validate_legal_citations([self.c],KEY)

    def test_adversarial(self):
        now=datetime.now(timezone.utc)
        cases=[
            ("tampered source", {"source_text":"fabricated"}, False),
            ("absent source", {"source_text":None}, True),
            ("invented excerpt", {"source_excerpt":"nonexistent article"}, True),
            ("future retrieval", {"retrieved_at":(now+timedelta(days=1)).isoformat()}, True),
            ("stale retrieval", {"retrieved_at":(now-timedelta(days=2)).isoformat()}, True),
            ("future effective", {"effective_at":(now+timedelta(days=1)).isoformat()}, True),
            ("expired", {"effective_until":(now-timedelta(days=1)).isoformat()}, True),
            ("unsigned applicability", {"applicable_at":(now+timedelta(days=1)).isoformat()}, False),
            ("inapplicable", {"temporally_applicable":False}, True),
            ("unofficial domain", {"url":"https://example.org/law"}, True),
            ("insecure transport", {"url":"http://www.bcn.cl/law"}, True),
            ("spoofed domain", {"url":"https://www.bcn.cl.example.org/law"}, True),
            ("userinfo", {"url":"https://user@www.bcn.cl/law"}, True),
            ("altered proposition", {"proposition":"invented rule"}, False),
        ]
        for name,changes,resign in cases:
            with self.subTest(name=name):
                c=copy.deepcopy(self.c)
                c.update(changes)
                if resign: self.sign(c)
                with self.assertRaises(GateError):
                    self.guard.validate_legal_citations([c],KEY)

    def test_unwired_verifiers_fail_closed(self):
        with self.assertRaises(GateError):
            FableGuard().validate_legal_citations([self.c],KEY)

    def test_independent_source_rejection(self):
        guard=FableGuard(legal_source_verifier=lambda c: False, legal_semantic_verifier=lambda c: True)
        with self.assertRaises(GateError):
            guard.validate_legal_citations([self.c],KEY)

    def test_independent_semantic_rejection(self):
        guard=FableGuard(legal_source_verifier=lambda c: True, legal_semantic_verifier=lambda c: False)
        with self.assertRaises(GateError):
            guard.validate_legal_citations([self.c],KEY)

    def test_missing_key(self):
        with self.assertRaises(GateError):
            self.guard.validate_legal_citations([self.c],None)

if __name__=="__main__":
    unittest.main()
