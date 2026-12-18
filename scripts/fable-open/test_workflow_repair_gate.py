"""Exercise the actual workflow gate offline, without network, Docker, model or credentials."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

WORKFLOW = Path(__file__).resolve().parents[2] / ".github/workflows/openclaw-host-preflight.yml"
BASE = "cab930f5b5a5be0cd82ee9a054621f3305337c4b"
PATH = "plugin-candidate/runtime/fable_runtime/quiebra.py"
BLOB = "64ce51db830f88a9d55e88d1a590c39bcf593628"
SOURCE = b"synthetic-source\n"

@unittest.skipUnless(shutil.which("jq") and shutil.which("bash"), "jq and bash required")
class GateTests(unittest.TestCase):
    def run_gate(self, receipts, target="quiebra-acceptance", symlink=False):
        workflow = WORKFLOW.read_text()
        start = workflow.index('          elif [[ "$mode" == audit && -f "$ROOT/quiebra-repair" ]]; then\n')
        end = workflow.index('          elif [[ "$mode" == audit ]]; then\n', start)
        block = "\n".join(line[10:] for line in workflow[start:end].splitlines()).replace("elif ", "if ", 1) + "\nfi\n"
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            candidate = root / "repair-checkout" / PATH
            candidate.parent.mkdir(parents=True)
            if symlink:
                other=root/"outside.py";other.write_bytes(SOURCE);candidate.symlink_to(other)
            else:
                candidate.write_bytes(SOURCE)
            (root / "quiebra-repair").touch()
            (root / "audit-meta.json").write_text(json.dumps(dict(commit=BASE,path=PATH,blob=BLOB,start=2,end=8,target=target)))
            for i, (rc, value) in enumerate(receipts, 1):
                (root/f"rc-{i}").write_text(str(rc))
                (root/f"result-{i}").write_text(json.dumps(value) if isinstance(value,dict) else value)
            harness = """
set -euo pipefail
ROOT=$1
mode=audit
request=synthetic
ids=dummy
attempt=1
python3() { cat "$ROOT/result-$attempt"; return "$(cat "$ROOT/rc-$attempt")"; }
docker() { :; }
run_turn() { attempt=$((attempt+1)); }
"""
            return subprocess.run(["bash","-c",harness+block,"_",td],capture_output=True,text=True,timeout=10)

    def receipt(self, **kwargs):
        r=dict(status="QUIEBRA_REAL_SOURCE_TEST_PASS",base=BASE,path=PATH,blob=BLOB,start=2,end=8,
               line=4,last_line=4,mode="logic",function="spec",replacement="synthetic",
               source_sha256=hashlib.sha256(SOURCE).hexdigest(),ready_for_cases=False)
        return dict(r,**kwargs)

    def test_valid(self):
        p=self.run_gate([(0,self.receipt())])
        self.assertEqual(p.returncode,0,p.stderr)
        self.assertIn("QUIEBRA_REAL_REPAIR_PASS_ROUND=1",p.stdout)

    def test_invalid_identity_scope_mode_and_digest(self):
        for change in [{"base":"a"*40},{"path":"elsewhere.py"},{"blob":"b"*40},{"source_sha256":"c"*64},
                       {"start":1},{"last_line":9},{"line":True},{"line":4.5},{"function":"other"},
                       {"ready_for_cases":True},{"mode":"catalog","function":None},{"extra":"do not log"}]:
            with self.subTest(change=change):
                p=self.run_gate([(0,self.receipt(**change))])
                self.assertNotEqual(p.returncode,0)
                self.assertIn("RECEIPT_INVALID",p.stderr)
                self.assertNotIn("PASS_ROUND",p.stdout)

    def test_catalog(self):
        p=self.run_gate([(0,self.receipt(mode="catalog",function=None))],target="quiebra-d06")
        self.assertEqual(p.returncode,0,p.stderr)

    def test_retry_then_pass(self):
        p=self.run_gate([(42,"SCHEMA\n"),(0,self.receipt())])
        self.assertEqual(p.returncode,0,p.stderr)
        self.assertIn("REJECTED_CODE=SCHEMA",p.stderr)
        self.assertIn("PASS_ROUND=2",p.stdout)

    def test_retry_exhausted(self):
        p=self.run_gate([(42,"SCHEMA\n"),(42,"LINE_SCOPE\n")])
        self.assertNotEqual(p.returncode,0)
        self.assertIn("ROUND=2 RC=42 REJECTED_CODE=LINE_SCOPE",p.stderr)
        self.assertIn("FEEDBACK_BUDGET_EXHAUSTED",p.stderr)

    def test_internal_failure(self):
        p=self.run_gate([(1,"SCHEMA\n")])
        self.assertNotEqual(p.returncode,0)
        self.assertIn("INTERNAL_FAILURE",p.stderr)
        self.assertNotIn("REJECTED_CODE=",p.stderr)

    def test_malformed_reason(self):
        for value in ("SCHE\nMA\n","SCHEMA\r\n","SCHEMA\n\n","SCHEMA","SECRET_PRIVATE_VALUE\n","SCHEMA"+"A"*130):
            with self.subTest(value=value):
                p=self.run_gate([(42,value)])
                self.assertNotEqual(p.returncode,0)
                self.assertIn("UNCLASSIFIED_REASON",p.stderr)
                self.assertNotIn("REJECTED_CODE=",p.stderr)

    def test_missing_digest(self):
        r=self.receipt()
        del r["source_sha256"]
        p=self.run_gate([(0,r)])
        self.assertNotEqual(p.returncode,0)
        self.assertIn("RECEIPT_INVALID",p.stderr)

    def test_symlink_candidate(self):
        p=self.run_gate([(0,self.receipt())],symlink=True)
        self.assertNotEqual(p.returncode,0)
        self.assertIn("CANDIDATE_MISSING",p.stderr)

    def test_logic_replacement_bounds(self):
        for replacement in ("é"*501,"a\n"*8+"a","a"*1001):
            with self.subTest(replacement_length=len(replacement)):
                p=self.run_gate([(0,self.receipt(replacement=replacement))])
                self.assertNotEqual(p.returncode,0)
                self.assertIn("RECEIPT_INVALID",p.stderr)

    def test_catalog_replacement_bounds(self):
        for replacement in ("é"*301,"one\ntwo"):
            p=self.run_gate([(0,self.receipt(mode="catalog",function=None,replacement=replacement))],target="quiebra-d06")
            self.assertNotEqual(p.returncode,0)
            self.assertIn("RECEIPT_INVALID",p.stderr)

    def test_receipt_with_trailing_text(self):
        p=self.run_gate([(0,json.dumps(self.receipt())+"\nnot json")])
        self.assertNotEqual(p.returncode,0)
        self.assertIn("RECEIPT_INVALID",p.stderr)

    def test_multiple_documents_rejected(self):
        raw=json.dumps(self.receipt())+"\n"+json.dumps(self.receipt())
        p=self.run_gate([(0,raw)])
        self.assertNotEqual(p.returncode,0)
        self.assertIn("RECEIPT_INVALID",p.stderr)


class ReviewedProposalTests(unittest.TestCase):
    def propose(self, proposal, blob=None, repair=True):
        workflow=WORKFLOW.read_text()
        start=workflow.index('          import json, pathlib, sys, re\n',workflow.index("<<'PY_AUDIT'"))
        end=workflow.index('          PY_AUDIT\n',start)
        code="\n".join(l[10:] for l in workflow[start:end].splitlines())
        raw=b"alpha = 1\nbeta = 2\ngamma = 3\n"
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            if repair: (root/"repair-mode").touch()
            (root/"repair-source.txt").write_bytes(raw)
            git_blob=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
            (root/"audit-meta.json").write_text(json.dumps(dict(start=1,end=2,path="scripts/fable-open/mediator.py",blob=blob or git_blob,target="agent")))
            (root/"agent.json").write_text(json.dumps(dict(meta=dict(stopReason="stop",aborted=False,agentMeta=dict(provider="fable-local",model="fable-llama",usage=dict(output=40))),payloads=[dict(text=json.dumps(proposal))])))
            p=subprocess.run(["python3","-c",code,td],capture_output=True,text=True,timeout=10)
            record=json.loads((root/"audit-result.json").read_text()) if (root/"audit-result.json").exists() else None
            candidate=(root/"repair-candidate.txt").read_bytes() if (root/"repair-candidate.txt").exists() else None
            return p,record,candidate

    def test_multi_line_review_only(self):
        p,r,c=self.propose(dict(first=1,last=2,replacement="alpha = 2\nbeta = 3"))
        self.assertEqual(p.returncode,0,p.stderr)
        self.assertEqual(c,b"alpha = 2\nbeta = 3\ngamma = 3\n")
        self.assertEqual(r["status"],"MODEL_EDIT_CANDIDATE_REQUIRES_INDEPENDENT_REVIEW")
        self.assertIs(r["execution_authorized"],False)
        self.assertIs(r["ready_for_cases"],False)
        self.assertIn("+alpha = 2",r["patch"])

    def test_reject_outside_reviewed_excerpt(self):
        p,r,c=self.propose(dict(first=2,last=3,replacement="beta = 3"))
        self.assertNotEqual(p.returncode,0)
        self.assertIsNone(c)

    def test_reject_wrong_source_identity(self):
        p,r,c=self.propose(dict(first=1,last=1,replacement="alpha = 9"),blob="a"*40)
        self.assertNotEqual(p.returncode,0)
        self.assertIsNone(c)

    def test_reject_secret_like_values(self):
        p,r,c=self.propose(dict(first=1,last=1,replacement="ghp_"+"A"*30))
        self.assertNotEqual(p.returncode,0)
        self.assertIsNone(c)

    def test_ordinary_audit_still_works(self):
        p,r,c=self.propose(dict(line=1,finding="Example",fix="Reviewed change"),repair=False)
        self.assertEqual(p.returncode,0,p.stderr)
        self.assertEqual(r["status"],"MODEL_FINDING_UNVERIFIED")
        self.assertIsNone(c)

if __name__=="__main__":
    unittest.main()
