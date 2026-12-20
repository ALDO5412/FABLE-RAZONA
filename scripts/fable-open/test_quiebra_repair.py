import unittest
from quiebra_repair import construct, qualify
from mediator import Rejected
SOURCE=b'''from types import MappingProxyType
OFFICIAL_SOURCES = MappingProxyType({
    "CIVIL": "old",
})
LEGAL_TAXONOMY = MappingProxyType({
    "FQ-01": ("old", ("law",)),
})
READY_FOR_CASES = False
'''
class RealScope(unittest.TestCase):
    def test_valid_real_catalog(self):
        _,new=construct(SOURCE,3,'    "CIVIL": "new",',1,7)
        self.assertIn(b'"new"',new)
    def test_catalog_line_separators_denied(self):
        for sep in ("\r", "\n", "\r\n", "\t", "\x7f", "\x85", "\u2028", "\u2029"):
            with self.subTest(separator=repr(sep)):
                with self.assertRaisesRegex(Rejected,"REPLACEMENT_FORMAT"):
                    construct(SOURCE,3,'    "CIVIL": "new",'+sep+'    # synthetic',1,7)
    def test_publisher_catalog_denies_line_separators_before_writes(self):
        import base64
        import datetime
        import json
        import os
        from unittest import mock
        import quiebra_publish as pub
        for sep in ("\r", "\n", "\r\n"):
            with self.subTest(separator=repr(sep)):
                blob=pub.git_blob(SOURCE)
                receipt=dict(status="QUIEBRA_REAL_SOURCE_TEST_PASS",base=pub.BASE,path=pub.PATH,blob=blob,
                    start=1,end=7,line=3,last_line=3,mode="catalog",function=None,
                    replacement='    "CIVIL": "new",'+sep+'    # synthetic',source_sha256="0"*64,ready_for_cases=False)
                env=dict(GITHUB_REPOSITORY="ALDO5412/FABLE-RAZONA",GITHUB_REF="refs/heads/feature/fable-agents-pr39",
                    BUDGET_ATTESTED_UTC=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    GITHUB_RUN_ID="12345",REPAIR_RECEIPT=base64.b64encode(json.dumps(receipt).encode()).decode())
                with mock.patch.object(pub,"BLOB",blob), mock.patch.object(pub,"api",return_value={"sha":blob,"content":base64.b64encode(SOURCE).decode()}) as api, mock.patch.dict(os.environ,env,clear=True):
                    with self.assertRaisesRegex(Rejected,"REPLACEMENT_FORMAT"):
                        pub.main()
                    api.assert_called_once_with("GET","/contents/"+pub.PATH+"?ref="+pub.BASE)
    def test_executable_denied(self):
        with self.assertRaises(Rejected): construct(SOURCE,3,'    "CIVIL": __import__("os").getcwd(),',1,7)
    def test_new_key_denied(self):
        with self.assertRaises(Rejected): construct(SOURCE,3,'    "OTHER": "new",',1,7)
    def test_scope_denied(self):
        with self.assertRaises(Rejected): construct(SOURCE,8,'READY_FOR_CASES = True',1,8)
    def test_outside_excerpt(self):
        with self.assertRaises(Rejected): construct(SOURCE,3,'    "CIVIL": "new",',4,7)
    def test_two_changes_denied(self):
        with self.assertRaises(Rejected): construct(SOURCE,3,'    "CIVIL": "new", "NEW": "x",',1,7)
    def test_unicode_controls_denied(self):
        with self.assertRaises(Rejected): construct(SOURCE,3,'    "CIVIL": "new\u202e",',1,7)
    def test_modern_github_token_denied(self):
        with self.assertRaises(Rejected): construct(SOURCE,3,'    "CIVIL": "github_pat_'+'A'*30+'",',1,7)
if __name__=="__main__": unittest.main()
