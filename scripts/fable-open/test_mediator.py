import importlib.util
import json
import pathlib
import tempfile
import subprocess
import sys
import unittest

spec = importlib.util.spec_from_file_location("mediator", pathlib.Path(__file__).with_name("mediator.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class Mediation(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.tmp.name)
        (self.root / "src").mkdir()
        self.p = self.root / "src/main.py"
        self.p.write_text("def f():\n    return 0\n")
        self.approved = {"src/main.py": m.digest(self.p.read_bytes())}
    def tearDown(self):
        self.tmp.cleanup()
    def plan(self, after, path="src/main.py", before="return 0"):
        return json.dumps({"edits":[{"path":path,"before":before,"after":after}]})
    def test_repair_after_failure(self):
        seen = []
        def gen(req):
            seen.append(req["feedback"])
            return self.plan("return 1" if len(seen)==1 else "return 2")
        result = m.repair_loop(self.root,self.approved,"fix",gen,lambda:"return 2" in self.p.read_text())
        self.assertEqual(seen,["INITIAL","TEST_FAILED"])
        self.assertEqual(result["status"],"TEST_PASS_CANDIDATE")
        self.assertFalse(result["commit_authorized"])
        self.assertIn("return 2",self.p.read_text())
    def test_actual_synthetic_process(self):
        seen=[]
        def generate(req):
            seen.append(req["feedback"])
            return self.plan("return 1" if len(seen)==1 else "return 2")
        test_file=self.root/"test_contract.py"
        test_file.write_text("from src.main import f\nassert f() == 2\n")
        def check():
            p=subprocess.run([sys.executable, str(test_file)],cwd=self.root,
                             capture_output=True,timeout=5,env={"PYTHONIOENCODING":"utf-8","PYTHONDONTWRITEBYTECODE":"1"})
            return p.returncode==0
        result=m.repair_loop(self.root,self.approved,"fix",generate,check)
        self.assertEqual(result["history"],[{"round":1,"result":"TEST_FAILED"},{"round":2,"result":"PASS"}])
        self.assertEqual(result["status"],"TEST_PASS_CANDIDATE")
    def test_exhaustion_restores(self):
        result=m.repair_loop(self.root,self.approved,"fix",lambda _:self.plan("return 1"),lambda:False)
        self.assertEqual(result["status"],"REJECTED")
        self.assertEqual(len(result["history"]),3)
        self.assertIn("return 0",self.p.read_text())
    def test_scope(self):
        result=m.repair_loop(self.root,self.approved,"fix",lambda _:self.plan("changed","../main.py"),lambda:True)
        self.assertEqual(result["history"][0]["result"],"SCOPE")
    def test_base_mismatch(self):
        with self.assertRaisesRegex(m.Rejected,"BASE_MISMATCH"):
            m.snapshot(self.root,{"src/main.py":"0"*64})
    def test_no_change(self):
        result=m.repair_loop(self.root,self.approved,"fix",lambda _:self.plan("return 0"),lambda:True)
        self.assertEqual(result["history"][0]["result"],"NO_CHANGE")
    def test_multiple_edits_resolve_against_original_snapshot(self):
        original=self.p.read_text()
        plan={"edits":[
            {"path":"src/main.py","before":"def f():\n","after":"def f():\n    # return 0\n"},
            {"path":"src/main.py","before":"    return 0\n","after":"    return 2\n"},
        ]}
        result=m.repair_loop(self.root,self.approved,"fix",lambda _:json.dumps(plan),
                             lambda:"return 2" in self.p.read_text())
        self.assertEqual(result["status"],"TEST_PASS_CANDIDATE")
        self.assertEqual(self.p.read_text(),"def f():\n    # return 0\n    return 2\n")
        self.assertEqual(original,"def f():\n    return 0\n")
    def test_noop_edit_is_ignored_when_plan_has_real_change(self):
        plan={"edits":[
            {"path":"src/main.py","before":"return 0","after":"return 0"},
            {"path":"src/main.py","before":"return 0","after":"return 1"},
        ]}
        result=m.repair_loop(self.root,self.approved,"fix",lambda _:json.dumps(plan),
                             lambda:"return 1" in self.p.read_text())
        self.assertEqual(result["status"],"TEST_PASS_CANDIDATE")
    def test_overlapping_edits_are_rejected(self):
        plan={"edits":[
            {"path":"src/main.py","before":"return 0","after":"return 1"},
            {"path":"src/main.py","before":"0","after":"2"},
        ]}
        result=m.repair_loop(self.root,self.approved,"fix",lambda _:json.dumps(plan),lambda:True)
        self.assertEqual(result["history"][0]["result"],"EDIT_OVERLAP")
        self.assertIn("return 0",self.p.read_text())
    def test_mutating_tests_denied(self):
        def bad():
            self.p.write_text("unexpected")
            return True
        result=m.repair_loop(self.root,self.approved,"fix",lambda _:self.plan("return 1"),bad)
        self.assertEqual(result["history"][0]["result"],"TEST_MUTATED_SOURCE")
        self.assertIn("return 0",self.p.read_text())
    def test_no_credentials_path(self):
        path=self.root/"src/auth.py"
        path.write_text("x=1")
        with self.assertRaisesRegex(m.Rejected,"PATH_DENIED"):
            m.snapshot(self.root,{"src/auth.py":m.digest(path.read_bytes())})
    def test_provider_token_and_unicode_controls_are_rejected(self):
        fake_pat = "github_" + "pat_" + "A" * 25
        for after in (fake_pat, "return 1\u202e", "return 1\x00"):
            result=m.repair_loop(self.root,self.approved,"fix",lambda _:self.plan(after),lambda:True)
            self.assertEqual(result["history"][0]["result"],"EDIT_DENIED")
    def test_symlink(self):
        link=self.root/"src/link.py"
        link.symlink_to(self.p)
        with self.assertRaisesRegex(m.Rejected,"SYMLINK_DENIED"):
            m.snapshot(self.root,{"src/link.py":m.digest(self.p.read_bytes())})
    def test_duplicate_keys_rejected(self):
        result=m.repair_loop(self.root,self.approved,"fix",
                             lambda _: '{"edits":[],"edits":[]}',
                             lambda:True)
        self.assertEqual(result["history"][0]["result"],"INVALID_JSON")
    def test_nan_rejected(self):
        result=m.repair_loop(self.root,self.approved,"fix",
                             lambda _:'{"edits":[{"path":"src/main.py","before":"return 0","after":NaN}]}',
                             lambda:True)
        self.assertEqual(result["history"][0]["result"],"INVALID_JSON")

if __name__ == "__main__":
    unittest.main()
