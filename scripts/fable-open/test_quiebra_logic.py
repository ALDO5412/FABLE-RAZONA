import unittest
from quiebra_logic import construct_logic
from mediator import Rejected
SRC=b'''def evaluate_finances(data):
    """Compute."""
    keys = {"a"}
    if type(data) is not dict: raise ValueError
    if set(data) != keys: raise ValueError
    net = max(0, data["a"])
    return {"moneda":"CLP", "neto_estimado":net, "brecha_pasivo":0, "cobertura_maxima_ppm":0}
def auth():
    return False
'''
class Logic(unittest.TestCase):
    def test_multiline(self):
        x='    amount = data["a"]\n    net = max(0, amount)'
        _,r,n=construct_logic(SRC,6,6,x,1,7);self.assertIn(b"amount",r);self.assertEqual(n,"evaluate_finances")
    def test_logic_carriage_returns_denied(self):
        for sep in ("\r", "\r\n", "\t", "\x7f", "\x85", "\u2028", "\u2029"):
            with self.subTest(separator=repr(sep)):
                with self.assertRaisesRegex(Rejected,"REPLACEMENT_FORMAT"):
                    construct_logic(SRC,6,6,'    amount = data["a"]'+sep+'    net = max(0, amount)',1,7)
    def test_publisher_logic_denies_carriage_returns_before_writes(self):
        import base64
        import datetime
        import json
        import os
        from unittest import mock
        import quiebra_publish as pub
        for sep in ("\r", "\r\n"):
            with self.subTest(separator=repr(sep)):
                blob=pub.git_blob(SRC)
                receipt=dict(status="QUIEBRA_REAL_SOURCE_TEST_PASS",base=pub.BASE,path=pub.PATH,blob=blob,
                    start=1,end=7,line=6,last_line=6,mode="logic",function="evaluate_finances",
                    replacement='    amount = data["a"]'+sep+'    net = max(0, amount)',source_sha256="0"*64,ready_for_cases=False)
                env=dict(GITHUB_REPOSITORY="ALDO5412/FABLE-RAZONA",GITHUB_REF="refs/heads/feature/fable-agents-pr39",
                    BUDGET_ATTESTED_UTC=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    GITHUB_RUN_ID="12345",REPAIR_RECEIPT=base64.b64encode(json.dumps(receipt).encode()).decode())
                with mock.patch.object(pub,"BLOB",blob), mock.patch.object(pub,"api",return_value={"sha":blob,"content":base64.b64encode(SRC).decode()}) as api, mock.patch.dict(os.environ,env,clear=True):
                    with self.assertRaisesRegex(Rejected,"REPLACEMENT_FORMAT"):
                        pub.main()
                    api.assert_called_once_with("GET","/contents/"+pub.PATH+"?ref="+pub.BASE)
    def test_guard(self):
        with self.assertRaises(Rejected):construct_logic(SRC,4,4,"    pass",1,7)
    def test_import(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,"    import os\n    net = 0",1,7)
    def test_io(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,'    net = open("secret").read()',1,7)
    def test_other(self):
        with self.assertRaises(Rejected):construct_logic(SRC,9,9,"    return True",8,9)
    def test_extra_return(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,"    if data: return 1\n    net = 0",1,7)
    def test_keys(self):
        with self.assertRaises(Rejected):construct_logic(SRC,7,7,'    return {"moneda":"CLP"}',1,7)
    def test_outside(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,"    net = 0\nREADY = True",1,7)
    def test_unicode_control(self):
        with self.assertRaises(Rejected):construct_logic(SRC,6,6,"    net = max(0, data['a'])\u202e",1,7)
if __name__=="__main__":unittest.main()
