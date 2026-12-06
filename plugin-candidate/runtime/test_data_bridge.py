import unittest
import hashlib
import hmac
from fable_runtime.core import canonical, sha256_bytes, GateError
from fable_runtime.data_bridge import DataBridge

class BridgeTests(unittest.TestCase):
    def setUp(self):
        self.key=b"x"*32
        self.source={"case_id":"TEST-DATA","evidence_id":"EV-DATA-2026-0001",
                     "sha256":"a"*64,"version":"1"}
    def exchange(self, envelope):
        req=envelope["request"]
        payload={"request_sha256":sha256_bytes(canonical(req)),
                 "status":"COMPLETED","result":{"value":"3"}}
        return {"payload":payload,"signature":hmac.new(self.key,canonical(payload),hashlib.sha256).hexdigest()}
    def invoke(self, exchange=None, allow=True, verify=True):
        bridge=DataBridge(exchange or self.exchange,self.key,lambda *a:allow,lambda *a:verify)
        return bridge("TEST-DATA","report","build",self.source)
    def test_authenticated(self):
        self.assertEqual(self.invoke(),{"value":"3"})
    def test_denied(self):
        with self.assertRaises(GateError): self.invoke(allow=False)
    def test_independent_verification(self):
        with self.assertRaises(GateError): self.invoke(verify=False)
    def test_tamper(self):
        def bad(e):
            r=self.exchange(e); r["payload"]["result"]={"value":"99"}; return r
        with self.assertRaises(GateError): self.invoke(bad)
    def test_replay(self):
        saved=[]
        def replay(e):
            if not saved: saved.append(self.exchange(e))
            return saved[0]
        self.invoke(replay)
        with self.assertRaises(GateError): self.invoke(replay)
    def test_cross_case(self):
        self.source["case_id"]="TEST-OTHER"
        with self.assertRaises(GateError): self.invoke()
if __name__=="__main__": unittest.main()
