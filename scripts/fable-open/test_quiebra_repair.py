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
