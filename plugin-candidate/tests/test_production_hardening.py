import copy, hashlib, hmac, json, os, tempfile, time, unittest, uuid
from pathlib import Path
from unittest.mock import patch
import sys
sys.path.insert(0, str(Path(__file__).parents[1]/"runtime"))
from fable_runtime.mediation import verify, POLICY_PATH, VERIFIER_VERSION
from fable_runtime.core import canonical, Policy

KEY=b"synthetic-current-key-at-least-32-bytes"
OLD=b"synthetic-previous-key-at-least-32-bytes"

def message(key=KEY, age=1):
    now=time.time()
    output={"claims":[]}
    p={"principal_sub":"TEST-OWNER","request_sha256":"a"*64,
       "policy_version":Policy.from_json(POLICY_PATH).policy_version,
       "policy_sha256":hashlib.sha256(POLICY_PATH.read_bytes()).hexdigest(),
       "verifier_version":VERIFIER_VERSION,"attestation_nonce":str(uuid.uuid4()),
       "issued_at":now-age,"expires_at":now-age+60,
       "envelope":{"case_id":"FABLE-TEST-HARDENING-2026","state_id":"TEST-STATE",
          "action_type":"ANALISIS","release_status":"CANDIDATE","product_hash":"b"*64,
          "output":output,"output_sha256":hashlib.sha256(canonical(output)).hexdigest()}}
    return {**{k:p[k] for k in ("principal_sub","request_sha256","policy_version","policy_sha256","verifier_version")},
       "nonce":str(uuid.uuid4()),"token":json.dumps({"payload":p,"signature":hmac.new(key,canonical(p),hashlib.sha256).hexdigest()})}

class ProductionHardening(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.env=patch.dict(os.environ,{"D06_NONCE_DB":self.tmp.name+"/nonces.sqlite","D06_SIGNING_KEY_PREVIOUS":""})
        self.env.start()
    def tearDown(self):
        self.env.stop();self.tmp.cleanup()
    def test_replay_different_transport_nonce_denied(self):
        m=message()
        self.assertEqual(verify(m,KEY)["status"],"PASS")
        m["nonce"]=str(uuid.uuid4())
        self.assertEqual(verify(m,KEY)["status"],"FAIL")
    def test_atomic_concurrent_replay(self):
        from concurrent.futures import ThreadPoolExecutor
        m=message()
        with ThreadPoolExecutor(max_workers=8) as pool:
            results=list(pool.map(lambda _:verify(m,KEY)["status"],range(8)))
        self.assertEqual(results.count("PASS"),1)
    def test_expiration_future_and_tamper(self):
        for age in (61,-10):
            self.assertEqual(verify(message(age=age),KEY)["status"],"FAIL")
        m=message();t=json.loads(m["token"]);t["payload"]["principal_sub"]="FORGED"
        m["token"]=json.dumps(t)
        self.assertEqual(verify(m,KEY)["status"],"FAIL")
    def test_rotation_and_removed_key(self):
        with patch.dict(os.environ,{"D06_SIGNING_KEY_PREVIOUS":OLD.decode()}):
            self.assertEqual(verify(message(OLD),KEY)["status"],"PASS")
            self.assertEqual(verify(message(KEY),KEY)["status"],"PASS")
        self.assertEqual(verify(message(OLD),KEY)["status"],"FAIL")
    def test_unavailable_replay_store_fails_closed(self):
        with patch.dict(os.environ,{"D06_NONCE_DB":"/missing-parent/not-present/nonces.db"}):
            self.assertEqual(verify(message(),KEY)["status"],"FAIL")
