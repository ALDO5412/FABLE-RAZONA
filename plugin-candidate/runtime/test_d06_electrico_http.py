"""Loopback HTTP regressions of the actual D06 server, with synthetic attestations."""
import hashlib
import hmac
import json
import os
from pathlib import Path
import select
import subprocess
import sys
import tempfile
import time
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from fable_runtime import mediation
from fable_runtime.core import canonical, sha256_bytes
from test_electrico import CASE, KEY, fixture, seal

SIGNING = b"synthetic-d06-http-signing-fixture"
TRANSPORT = "synthetic-d06-http-transport-fixture"

def signed_request(e, permissions=("LEGAL_VALIDATE",)):
    policy_hash = hashlib.sha256(mediation.POLICY_PATH.read_bytes()).hexdigest()
    now = time.time()
    context = dict(request_sha256=sha256_bytes(canonical(e)), principal_sub="synthetic-test-user",
                   policy_version=mediation.Policy.from_json(mediation.POLICY_PATH).policy_version,
                   policy_sha256=policy_hash, verifier_version=mediation.VERIFIER_VERSION)
    grant = dict(case_id=e["case_id"], permissions=list(permissions), issued_at=now, expires_at=now+40)
    attestation = dict(context, issued_at=now, expires_at=now+40, memory_authorization=grant, envelope=e)
    signature = hmac.new(SIGNING, canonical(attestation), hashlib.sha256).hexdigest()
    return dict(context, nonce="http-fixture-nonce", token=json.dumps(dict(payload=attestation, signature=signature)))

class D06ElectricHttp(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        folder = tempfile.TemporaryDirectory()
        cls.addClassCleanup(folder.cleanup)
        # The trusted-provider module exists only in a temporary test directory, not the package.
        Path(folder.name,"test_host.py").write_text(
            "from test_electrico import host, source\n"
            "def legal_source_verifier(c): return source(c)\n"
            "def legal_semantic_verifier(c): return host(c)\n"
            "def receipt_verifier(r): return False\n")
        cls.working = folder.name

    def start(self, provider):
        env = dict(os.environ, PORT="0", D06_BIND_HOST="127.0.0.1",
                   D06_SIGNING_KEY=SIGNING.decode(), D06_TRANSPORT_TOKEN=TRANSPORT,
                   D06_REVIEWER_KEY=KEY.decode(), D06_HOST_PROVIDER_MODULE=provider,
                   PYTHONPATH=os.pathsep.join((self.working, str(Path(__file__).resolve().parent))))
        p = subprocess.Popen([sys.executable,"-m","fable_runtime.mediation","--serve"],
                             env=env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        def cleanup():
            if p.poll() is None:
                p.kill()
            p.communicate(timeout=5)
        self.addCleanup(cleanup)
        if not select.select([p.stdout], [], [], 8)[0]:
            self.fail("D06 HTTP startup timed out")
        ready = json.loads(p.stdout.readline())
        self.assertIs(ready["ready"], True)
        return f"http://127.0.0.1:{ready['port']}"

    def post(self, endpoint, msg, credential=TRANSPORT):
        headers = {"Content-Type":"application/json"}
        if credential is not None:
            headers["Authorization"] = "Bearer "+credential
        request = Request(endpoint+"/verify", data=canonical(msg), headers=headers)
        try:
            response = urlopen(request, timeout=5)
        except HTTPError as e:
            response = e
        with response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None

    def test_authenticated_positive_route_matrix(self):
        from fable_runtime.electrico import ROUTES
        endpoint = self.start("test_host")
        for route in ROUTES:
            with self.subTest(route=route):
                e = fixture(route)
                code, result = self.post(endpoint, signed_request(e))
                self.assertEqual(code, 200)
                self.assertEqual(result["legal_decision"]["outcome"], "PASS")
                self.assertEqual(result["memory_authorization"]["permissions"], ["LEGAL_VALIDATE"])
                self.assertEqual(result["memory_authorization"]["case_id"], CASE)
                self.assertEqual(result["legal_decision"]["envelope_sha256"], sha256_bytes(canonical(e)))

    def test_authenticated_legal_rejections(self):
        endpoint = self.start("test_host")
        unsigned = fixture("BOLETA")
        unsigned["electrico_receipt"]["signature"] = "0"*64
        strategy = fixture("ESCALAMIENTO")
        strategy["output"]["strategy"]["fallback"]["action"] = strategy["output"]["strategy"]["next_action"]
        seal(strategy)
        for name, e in (("recibo", unsigned),("estrategia",strategy)):
            with self.subTest(name=name):
                code, result = self.post(endpoint, signed_request(e))
                self.assertEqual(code, 200)
                self.assertEqual(result["legal_decision"]["outcome"], "FAIL")

    def test_no_independent_provider(self):
        endpoint = self.start("")
        msg = signed_request(fixture("DANOS"))
        msg["D06_HOST_PROVIDER_MODULE"] = "test_host"
        code, result = self.post(endpoint,msg)
        self.assertEqual(code,200)
        self.assertEqual(result["legal_decision"]["outcome"],"FAIL")

    def test_unauthenticated_denied(self):
        endpoint = self.start("test_host")
        self.assertEqual(self.post(endpoint,signed_request(fixture("CORTE")),None),(401,None))

    def test_electrical_review_never_grants_memory_permissions(self):
        endpoint = self.start("test_host")
        msg = signed_request(fixture("BOLETA"), ("MEMORY_READ",))
        self.assertEqual(self.post(endpoint,msg),(403,{"status":"FAIL"}))

    def test_expired_or_wrong_build_attestation_denied(self):
        endpoint = self.start("test_host")
        msg = signed_request(fixture("MEDIDOR"))
        token = json.loads(msg["token"])
        token["payload"]["issued_at"] -= 120
        token["payload"]["expires_at"] -= 120
        token["signature"] = hmac.new(SIGNING, canonical(token["payload"]), hashlib.sha256).hexdigest()
        msg["token"] = json.dumps(token)
        self.assertEqual(self.post(endpoint,msg),(403,{"status":"FAIL"}))
        msg = signed_request(fixture("MEDIDOR"))
        msg["verifier_version"]="different-protocol"
        self.assertEqual(self.post(endpoint,msg),(403,{"status":"FAIL"}))

if __name__ == "__main__":
    unittest.main()
