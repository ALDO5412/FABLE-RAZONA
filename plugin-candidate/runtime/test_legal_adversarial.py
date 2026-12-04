import copy
import hashlib
import hmac
import unittest
from strategy_fixture import strategy_fixture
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


    def test_d06_host_verifier_wiring(self):
        import json, time
        from unittest.mock import patch
        from fable_runtime import mediation
        signing_key=b"S"*32
        now=time.time()
        context=dict(request_sha256="a"*64, principal_sub="synthetic", nonce="synthetic-nonce", policy_version=mediation.Policy.from_json(mediation.POLICY_PATH).policy_version, policy_sha256=hashlib.sha256(mediation.POLICY_PATH.read_bytes()).hexdigest(), verifier_version=mediation.VERIFIER_VERSION)
        grant=dict(case_id="TEST-LEGAL-WIRING",permissions=["MEMORY_READ"],issued_at=now,expires_at=now+30)
        envelope=dict(case_id=grant["case_id"],legal_citations=[self.c])
        payload={k:v for k,v in context.items() if k!="nonce"}
        payload.update(issued_at=now,expires_at=now+30,memory_authorization=grant,envelope=envelope)
        message=dict(context,token=json.dumps(dict(payload=payload,signature=hmac.new(signing_key,canonical(payload),hashlib.sha256).hexdigest())))
        source=lambda c: True
        semantic=lambda c: True
        with patch.object(mediation,"FableGuard") as guard:
            guard.return_value.validate_output.return_value={"status":"PASS"}
            result=mediation.verify(message,signing_key,KEY,legal_source_verifier=source,legal_semantic_verifier=semantic)
            self.assertEqual(result["status"],"PASS")
            self.assertIs(guard.call_args.kwargs["legal_source_verifier"],source)
            self.assertIs(guard.call_args.kwargs["legal_semantic_verifier"],semantic)
            guard.return_value.validate_output.side_effect=GateError("CITATION_SOURCE","denied")
            self.assertEqual(mediation.verify(message,signing_key,KEY,legal_source_verifier=source,legal_semantic_verifier=semantic),{"status":"FAIL"})


    def test_d06_real_guard_synthetic(self):
        import json, time
        from fable_runtime import mediation
        signing_key=b"S"*32
        now=time.time()
        context=dict(request_sha256="a"*64, principal_sub="synthetic", nonce="synthetic-nonce", policy_version=mediation.Policy.from_json(mediation.POLICY_PATH).policy_version, policy_sha256=hashlib.sha256(mediation.POLICY_PATH.read_bytes()).hexdigest(), verifier_version=mediation.VERIFIER_VERSION)
        grant=dict(case_id="TEST-LEGAL-WIRING",permissions=["MEMORY_READ"],issued_at=now,expires_at=now+30)
        output={"strategy":strategy_fixture(),"claims":[{"epistemic":"I","inference_chain":["synthetic"],"evidence_ids":[]}]}
        envelope=dict(case_id=grant["case_id"],action_type="ANALISIS",release_status="CANDIDATE",product_hash="a"*64,author_id="synthetic-author",output=output,output_sha256=sha256_bytes(canonical(output)),legal_citations=[self.c])
        coverage=dict(reviewer_id="synthetic-reviewer",classification="LEGAL",complete_review=True,all_propositions_supported=True)
        def message():
            signed=dict(coverage,case_id=envelope["case_id"],output_sha256=envelope["output_sha256"],citations_sha256=sha256_bytes(canonical(envelope["legal_citations"])))
            envelope["legal_coverage_receipt"]=dict(coverage,signature=hmac.new(KEY,canonical(signed),hashlib.sha256).hexdigest())
            payload={k:v for k,v in context.items() if k!="nonce"}
            payload.update(issued_at=now,expires_at=now+30,memory_authorization=grant,envelope=envelope)
            return dict(context,token=json.dumps(dict(payload=payload,signature=hmac.new(signing_key,canonical(payload),hashlib.sha256).hexdigest())))
        yes=lambda c: True
        no=lambda c: False
        for name,source,semantic,expected in [("positive",yes,yes,"PASS"),("missing source",None,yes,"FAIL"),("missing semantic",yes,None,"FAIL"),("source denied",no,yes,"FAIL"),("semantic denied",yes,no,"FAIL")]:
            with self.subTest(name=name):
                self.assertEqual(mediation.verify(message(),signing_key,KEY,legal_source_verifier=source,legal_semantic_verifier=semantic)["status"],expected)
        envelope["legal_citations"]=[]
        self.assertEqual(mediation.verify(message(),signing_key,KEY,legal_source_verifier=yes,legal_semantic_verifier=yes)["status"],"FAIL")


    def test_nonlegal_classification_gate(self):
        output={"claims":[{"text":"Synthetic legal assertion"}]}
        envelope=dict(case_id="TEST-CLASSIFICATION",author_id="author",output=output,output_sha256=sha256_bytes(canonical(output)),legal_citations=[])
        receipt=dict(reviewer_id="reviewer",classification="NON_LEGAL",complete_review=True,all_propositions_supported=True)
        signed=dict(receipt,case_id=envelope["case_id"],output_sha256=envelope["output_sha256"],citations_sha256=sha256_bytes(canonical([])))
        envelope["legal_coverage_receipt"]=dict(receipt,signature=hmac.new(KEY,canonical(signed),hashlib.sha256).hexdigest())
        for verifier in (None,lambda c: False):
            with self.assertRaises(GateError):
                FableGuard(legal_semantic_verifier=verifier).validate_legal_coverage(envelope,KEY)
        seen=[]
        def independent_review(request):
            seen.append(request)
            return True
        FableGuard(legal_semantic_verifier=independent_review).validate_legal_coverage(envelope,KEY)
        self.assertEqual(seen,[dict(review_scope="COMPLETE_OUTPUT_CLASSIFICATION",output=output,classification="NON_LEGAL")])

    def test_real_entrypoints_fail_closed(self):
        import json, os, subprocess, sys, urllib.request, urllib.error
        env = dict(os.environ, D06_HOST_PROVIDER_MODULE="nonexistent_d06_provider",
                   D06_TRANSPORT_TOKEN="T"*32, D06_BIND_HOST="127.0.0.1", PORT="0")
        command = [sys.executable, "-m", "fable_runtime.mediation"]
        result = subprocess.run(command, input='{}', text=True, capture_output=True,
                                env=env, timeout=10, check=True)
        self.assertEqual(json.loads(result.stdout), {"status":"FAIL"})
        with subprocess.Popen(command+["--serve"], env=env, stdout=subprocess.PIPE,
                              stderr=subprocess.PIPE, text=True) as process:
            try:
                ready = json.loads(process.stdout.readline())
                req = urllib.request.Request(
                    "http://127.0.0.1:%d/verify" % ready["port"],
                    data=b'{}', headers={"Authorization":"Bearer "+"T"*32,
                                          "Content-Type":"application/json"})
                with self.assertRaises(urllib.error.HTTPError) as error:
                    urllib.request.urlopen(req, timeout=5)
                self.assertEqual(error.exception.code, 403)
                self.assertEqual(json.loads(error.exception.read()), {"status":"FAIL"})
            finally:
                process.terminate()
                process.wait(timeout=5)

    def test_positive_real_host_entrypoints(self):
        import json, time
        from fable_runtime import mediation
        signing_key=b"S"*32
        now=time.time()
        context=dict(request_sha256="a"*64, principal_sub="synthetic", nonce="synthetic-nonce", policy_version=mediation.Policy.from_json(mediation.POLICY_PATH).policy_version, policy_sha256=hashlib.sha256(mediation.POLICY_PATH.read_bytes()).hexdigest(), verifier_version=mediation.VERIFIER_VERSION)
        grant=dict(case_id="TEST-LEGAL-WIRING",permissions=["MEMORY_READ"],issued_at=now,expires_at=now+30)
        output={"strategy":strategy_fixture(),"claims":[{"epistemic":"I","inference_chain":["synthetic"],"evidence_ids":[]}]}
        envelope=dict(case_id=grant["case_id"],action_type="ANALISIS",release_status="CANDIDATE",product_hash="a"*64,author_id="synthetic-author",output=output,output_sha256=sha256_bytes(canonical(output)),legal_citations=[self.c])
        coverage=dict(reviewer_id="synthetic-reviewer",classification="LEGAL",complete_review=True,all_propositions_supported=True)
        def message():
            signed=dict(coverage,case_id=envelope["case_id"],output_sha256=envelope["output_sha256"],citations_sha256=sha256_bytes(canonical(envelope["legal_citations"])))
            envelope["legal_coverage_receipt"]=dict(coverage,signature=hmac.new(KEY,canonical(signed),hashlib.sha256).hexdigest())
            payload={k:v for k,v in context.items() if k!="nonce"}
            payload.update(issued_at=now,expires_at=now+30,memory_authorization=grant,envelope=envelope)
            return dict(context,token=json.dumps(dict(payload=payload,signature=hmac.new(signing_key,canonical(payload),hashlib.sha256).hexdigest())))
        import os, sys, subprocess, tempfile, urllib.request, urllib.error
        from pathlib import Path
        with tempfile.TemporaryDirectory() as directory:
            provider = Path(directory) / "d06_fixture_provider.py"
            provider.write_text(
                "def legal_source_verifier(c):\n"
                "    return c.get('source_text') == 'Synthetic fixture, not actual law'\n"
                "def legal_semantic_verifier(c):\n"
                "    return c.get('proposition') == 'Synthetic proposition' or (c.get('review_scope') == 'FABLE_STRATEGY_V1' and c.get('case_id') == 'TEST-LEGAL-WIRING')\n"
                "def receipt_verifier(*args, **kwargs):\n"
                "    return False\n", encoding="utf-8")
            env = dict(os.environ, PYTHONPATH=directory+os.pathsep+os.environ.get("PYTHONPATH",""),
                       D06_HOST_PROVIDER_MODULE="d06_fixture_provider",
                       D06_SIGNING_KEY="S"*32, D06_REVIEWER_KEY=KEY.decode(),
                       D06_TRANSPORT_TOKEN="T"*32, D06_BIND_HOST="127.0.0.1", PORT="0")
            cmd = [sys.executable, "-m", "fable_runtime.mediation"]
            def cli(msg, configuration):
                run = subprocess.run(cmd, input=json.dumps(msg), text=True,
                                     capture_output=True, env=configuration, timeout=10, check=True)
                return json.loads(run.stdout)["status"]
            msg = message()
            msg["D06_HOST_PROVIDER_MODULE"] = "nonexistent_request_provider"
            self.assertEqual(cli(msg, env), "PASS")
            self.assertEqual(cli(msg, dict(env,D06_HOST_PROVIDER_MODULE="")), "FAIL")
            self.assertEqual(cli(msg, dict(env,D06_HOST_PROVIDER_MODULE="missing_provider")), "FAIL")
            with subprocess.Popen(cmd+["--serve"], env=env, stdout=subprocess.PIPE,
                                  stderr=subprocess.PIPE, text=True) as process:
                try:
                    ready = json.loads(process.stdout.readline())
                    req = urllib.request.Request(
                        "http://127.0.0.1:%d/verify" % ready["port"],
                        data=json.dumps(msg).encode(),
                        headers={"Authorization":"Bearer "+"T"*32,
                                 "Content-Type":"application/json"})
                    with urllib.request.urlopen(req, timeout=5) as response:
                        self.assertEqual(response.status, 200)
                        self.assertEqual(json.load(response)["status"], "PASS")
                finally:
                    process.terminate()
                    process.wait(timeout=5)

if __name__=="__main__":
    unittest.main()
