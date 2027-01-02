import json
import subprocess
import unittest
from qualification_adapter import qualify, TEST, BEFORE
from mediator import digest, Rejected

def payload(replace="n > 0"):
    return json.dumps({"cases":["zero","positive","negative"],"edit":{"path":"ledger.js","find":"n >= 0","replace":replace},"explanation":"Exclude zero, count positive numbers."}).encode()

def node_test(source):
    result=subprocess.run(["node","--input-type=module","-e",TEST],input=source,capture_output=True,timeout=5)
    return result.returncode==0 and result.stdout.strip()==b"FABLE_OPEN_MEDIATOR_SANDBOX_TEST_PASS"

class AdapterTest(unittest.TestCase):
    def test_actual_synthetic_candidate(self):
        for predicate in ("n > 0","0 < n"):
            raw=payload(predicate)
            result=qualify(raw,node_test)
            self.assertEqual(result["source_sha256"],digest(BEFORE.replace(b"n >= 0",predicate.encode())))
            self.assertEqual(result["payload_sha256"],digest(raw))
    def test_bad_candidate(self):
        with self.assertRaises(Rejected):
            qualify(payload("process.exit(0)"),node_test)
    def test_schema_drifts_are_rejected(self):
        extra=json.dumps({"cases":["zero","positive","negative"],"edit":{"path":"ledger.js","find":"n >= 0","replace":"n > 0"},"explanation":"Exclude zero, count positive numbers.","extra":True}).encode()
        with self.assertRaises(Rejected):
            qualify(extra,node_test)
        bad_edit=json.dumps({"cases":["zero","positive","negative"],"edit":{"path":"ledger.js","find":"n >= 0","replace":"n > 0","extra":True},"explanation":"Exclude zero, count positive numbers."}).encode()
        with self.assertRaises(Rejected):
            qualify(bad_edit,node_test)
    def test_invalid_json_rejected(self):
        with self.assertRaises((Rejected, json.JSONDecodeError)):
            qualify(b"{",node_test)
    def test_test_failure(self):
        with self.assertRaisesRegex(Rejected,"MEDIATOR_TEST_REJECTED"):
            qualify(payload(),lambda _:False)

if __name__=="__main__":
    unittest.main()
