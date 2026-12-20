"""Exercise the actual workflow gate offline, without network, Docker, model or credentials."""
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest import mock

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
        for replacement in ("é"*501,"a\n"*8+"a","a"*1001,"one\rtwo","one\r\ntwo","one\ttwo","one\x7ftwo","one\x85two","one\u2028two","one\u2029two"):
            with self.subTest(replacement_length=len(replacement)):
                p=self.run_gate([(0,self.receipt(replacement=replacement))])
                self.assertNotEqual(p.returncode,0)
                self.assertIn("RECEIPT_INVALID",p.stderr)

    def test_catalog_replacement_bounds(self):
        for replacement in ("é"*301,"one\ntwo","one\rtwo","one\r\ntwo","one\ttwo","one\x7ftwo","one\x85two","one\u2028two","one\u2029two"):
            p=self.run_gate([(0,self.receipt(mode="catalog",function=None,replacement=replacement))],target="quiebra-d06")
            self.assertNotEqual(p.returncode,0)
            self.assertIn("RECEIPT_INVALID",p.stderr)

    def test_logic_lf_multiline_valid(self):
        p=self.run_gate([(0,self.receipt(replacement="one\ntwo"))])
        self.assertEqual(p.returncode,0,p.stderr)
        self.assertIn("RECEIPT_VALID",p.stderr)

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
    def propose(self, proposal=None, blob=None, repair=True, raw_text=None):
        workflow=WORKFLOW.read_text()
        start=workflow.index('          import difflib, hashlib, json, pathlib, re, sys, unicodedata\n',workflow.index("<<'PY_AUDIT'"))
        end=workflow.index('          PY_AUDIT\n',start)
        code="\n".join(l[10:] for l in workflow[start:end].splitlines())
        raw=b"alpha = 1\nbeta = 2\ngamma = 3\n"
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            if repair: (root/"repair-mode").touch()
            (root/"repair-source.txt").write_bytes(raw)
            git_blob=hashlib.sha1(b"blob "+str(len(raw)).encode()+b"\0"+raw).hexdigest()
            (root/"audit-meta.json").write_text(json.dumps(dict(start=1,end=2,path="scripts/fable-open/mediator.py",blob=blob or git_blob,target="agent")))
            text=raw_text if raw_text is not None else json.dumps(proposal)
            (root/"agent.json").write_text(json.dumps(dict(meta=dict(stopReason="stop",aborted=False,agentMeta=dict(provider="fable-local",model="fable-llama",usage=dict(output=40))),payloads=[dict(text=text)])))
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

    def test_json_duplicate_keys_literal_escaped_and_nested_are_rejected(self):
        for raw in (
            '{"first":1,"last":1,"replacement":"alpha = 2","first":1}',
            r'{"first":1,"last":1,"replacement":"alpha = 2","\u0066irst":1}',
            '{"first":1,"last":1,"replacement":"alpha = 2","nested":{"x":1,"x":2}}',
        ):
            with self.subTest(raw=raw):
                p,record,c=self.propose(raw_text=raw)
                self.assertEqual(p.returncode,42)
                self.assertIn("AUDIT_INVALID_JSON",p.stderr)
                self.assertIsNone(record)
                self.assertIsNone(c)

    def test_invalid_json_and_nonstandard_numbers_are_rejected(self):
        for raw in ('{"first":1,}', '{"first":1} trailing', '{"first":NaN}', '['*10000+'0'+']'*10000):
            with self.subTest(raw=raw):
                p,record,_=self.propose(raw_text=raw)
                self.assertEqual(p.returncode,42)
                self.assertIn("AUDIT_INVALID_JSON",p.stderr)
                self.assertIsNone(record)

    def test_unsafe_audit_text_is_rejected(self):
        for finding in ("synthetic@example.test","ghp_"+"A"*30,"untrusted\u202eoutput","bad\x00text"):
            with self.subTest(finding=finding):
                p,record,_=self.propose(dict(line=1,finding=finding,fix="Reviewed change"),repair=False)
                self.assertEqual(p.returncode,42)
                self.assertIn("AUDIT_UNSAFE_OUTPUT",p.stderr)
                self.assertIsNone(record)

class AuditRetryTests(unittest.TestCase):
    def run_audit(self, initial, retry=None):
        workflow=WORKFLOW.read_text()
        start=workflow.index('          elif [[ "$mode" == audit ]]; then\n')
        start=workflow.index('\n',start)+1
        end=workflow.index('          else\n            jq -e ',start)
        block="\n".join(line[10:] for line in workflow[start:end].splitlines())
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            (root/"agent.json").write_text(json.dumps(dict(
                meta=dict(stopReason="stop",aborted=False,agentMeta=dict(provider="fable-local",model="fable-llama",usage=dict(output=40))),
                payloads=[dict(text=initial)])))
            if retry is not None:
                (root/"valid-agent.json").write_text(json.dumps(dict(
                    meta=dict(stopReason="stop",aborted=False,agentMeta=dict(provider="fable-local",model="fable-llama",usage=dict(output=42))),
                    payloads=[dict(text=retry)])))
            (root/"audit-meta.json").write_text(json.dumps(dict(start=1,end=2,path="src/synthetic.py",blob="0"*40,target="agent")))
            harness="""
set -euo pipefail
ROOT=$1
mode=audit
turn_tokens=20
request='Reviewed synthetic fragment: line 1.'
ids=synthetic-container
key=agent:fable-local-pilot:cron:fable-source-audit
retries=0
docker() { test "$1" = rm && test "$2" = -f && test "$3" = "$ids"; }
run_turn() {
  retries=$((retries+1))
  test "$key" = agent:fable-local-pilot:cron:fable-source-audit-retry
  [[ "$request" == *"Reviewed synthetic fragment: line 1."* && "$request" == *"AUDIT_INVALID_JSON"* && "$request" == *'{"line":integer,"finding":string,"fix":string}'* ]]
  cp "$ROOT/valid-agent.json" "$ROOT/agent.json"
  turn_tokens=21
}
"""
            env={"PATH":"/usr/bin:/bin"}
            p=subprocess.run(["bash","-c",harness+block,"_",td],capture_output=True,text=True,timeout=10,env=env)
            result=json.loads((root/"audit-result.json").read_text()) if (root/"audit-result.json").exists() else None
            rejection=(root/"audit-rejection.txt").read_text() if (root/"audit-rejection.txt").exists() else None
            return p,result,rejection

    def test_one_isolated_retry_revalidates_exact_audit_schema(self):
        p,result,rejection=self.run_audit('{"line":1,"line":1,"finding":"x","fix":"y"}',
                                          '{"line":1,"finding":"Synthetic defect","fix":"Reviewed correction"}')
        self.assertEqual(p.returncode,0,p.stderr)
        self.assertIn("FABLE_OPEN_AUDIT_VALIDATED_ROUND=2",p.stdout)
        self.assertIn("AUDIT_INVALID_JSON",p.stderr)
        self.assertEqual(result["finding"]["finding"],"Synthetic defect")
        self.assertEqual(rejection,"")

    def test_retry_budget_is_one(self):
        p,result,rejection=self.run_audit('invalid',retry='still invalid')
        self.assertNotEqual(p.returncode,0)
        self.assertIn("AUDIT_FEEDBACK_BUDGET_EXHAUSTED",p.stderr)
        self.assertIsNone(result)
        self.assertEqual(rejection,"AUDIT_INVALID_JSON\n")

class StructuredOutputTests(unittest.TestCase):
    def gate_namespace(self):
        workflow=WORKFLOW.read_text()
        start=workflow.index('          """Pilot-only loopback gate.')
        end=workflow.index('          PY_GATE\n',start)
        code="\n".join(line[10:] for line in workflow[start:end].splitlines())
        namespace={"__name__":"test_prompt_gate"}
        exec(compile(code,"prompt-gate.py","exec"),namespace)
        return namespace

    def test_provider_schemas_are_closed_and_exact(self):
        namespace=self.gate_namespace()
        schemas=namespace["OUTPUT_SCHEMAS"]
        expected={
            "qualification":{"cases","edit","explanation"},
            "audit":{"line","finding","fix"},
            "audit_repair":{"first","last","replacement"},
            "audit_quiebra_logic":{"first","last","replacement"},
            "audit_quiebra_catalog":{"line","replacement"},
        }
        for mode,keys in expected.items():
            with self.subTest(mode=mode):
                schema=schemas[mode]
                self.assertEqual(set(schema["properties"]),keys)
                self.assertEqual(set(schema["required"]),keys)
                self.assertIs(schema["additionalProperties"],False)
        body={"model":"fable-llama","messages":[]}
        constrained=namespace["constrain_output"](body,"audit")
        self.assertEqual(constrained["response_format"]["type"],"json_schema")
        self.assertIs(constrained["response_format"]["json_schema"]["strict"],True)
        self.assertEqual(constrained["response_format"]["json_schema"]["schema"],schemas["audit"])
        self.assertNotIn("response_format",namespace["constrain_output"]({"model":"fable-llama"},"real"))

    def test_client_cannot_override_constrained_output_or_add_tools(self):
        inspect=self.gate_namespace()["inspect"]
        base={"model":"fable-llama","max_tokens":160,"messages":[{"role":"user","content":"synthetic"}]}
        for extra in ({"response_format":{"type":"json_object"}},{"tools":[{}]},{"functions":[{}]}):
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                inspect(dict(base,**extra),max_output=160)
        workflow=WORKFLOW.read_text()
        self.assertIn('"tools":{"deny":["*"],"elevated":{"enabled":false}}',workflow)
        self.assertIn('docker rm -f "$ids" >/dev/null',workflow)

    def test_all_structured_modes_reach_the_llama_upstream(self):
        namespace=self.gate_namespace()
        class Response:
            status=200
            def __init__(self,body,content_type="application/json"):
                self.body=body
                self.content_type=content_type
            def read(self,_size=-1):
                body,self.body=self.body,b""
                return body
            def read1(self,_size=-1):
                return self.read(_size)
            def getheader(self,name,default=None):
                return self.content_type if name=="Content-Type" else default
        class Connection:
            generated=[]
            def __init__(self,_host,_port,timeout=None):
                self.path=None
            def request(self,_method,path,body,_headers):
                self.path=path
                if path=="/v1/chat/completions":
                    self.generated.append(json.loads(body))
                    self.response=Response(b'{"choices":[{"message":{"content":"{}"}}]}')
                elif path.endswith("/input_tokens"):
                    self.response=Response(b'{"input_tokens":10}')
                else:
                    self.response=Response(b'{"tokens":[1]}')
            def getresponse(self):
                return self.response
            def close(self):
                pass
        message={"model":"fable-llama","max_tokens":160,"messages":[
            {"role":"system","content":"## Care\nSynthetic only.\n## Sandbox\nNo tools."},
            {"role":"user","content":"Review synthetic fragment."}]}
        modes=("qualification","audit","audit_repair","audit_quiebra_logic","audit_quiebra_catalog")
        for mode in modes:
            with self.subTest(mode=mode), mock.patch.object(namespace["http"].client,"HTTPConnection",Connection):
                Connection.generated=[]
                handler=object.__new__(namespace["Handler"])
                handler.server=type("Gate",(),{"mode":mode,"attempts":0})()
                handler.path="/v1/chat/completions"
                handler.headers={"Content-Length":str(len(json.dumps(message).encode()))}
                handler.rfile=io.BytesIO(json.dumps(message).encode())
                handler.wfile=io.BytesIO()
                handler.send_response=lambda _status: None
                handler.send_header=lambda _name,_value: None
                handler.end_headers=lambda: None
                namespace["host_available"]=lambda: 1024**3
                handler.do_POST()
                self.assertEqual(len(Connection.generated),1)
                self.assertEqual(Connection.generated[0]["response_format"]["type"],"json_schema")
                self.assertEqual(Connection.generated[0]["response_format"]["json_schema"]["schema"],namespace["OUTPUT_SCHEMAS"][mode])

if __name__=="__main__":
    unittest.main()
