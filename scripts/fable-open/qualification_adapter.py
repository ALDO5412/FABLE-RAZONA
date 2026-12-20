"""Bridge the existing OpenClaw qualification payload to the trusted mediator.

The only executable candidate is the previously accredited synthetic ledger fixture.
The model cannot choose commands, targets, credentials or the publishing branch.
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from mediator import digest, repair_loop, require, strict_json

PATH = "src/ledger.mjs"
BEFORE = b"export function countPositive(values) {\n  return values.filter(n => n >= 0).length;\n}\n"
TEST = r"""
import assert from 'node:assert/strict';
let data = '';
for await (const chunk of process.stdin) data += chunk;
assert.ok(data.length <= 256);
const {countPositive} = await import('data:text/javascript;base64,'+Buffer.from(data).toString('base64'));
for (const [input, want] of [
 [[],0], [[0],0], [[-1,0,1],1], [[-0,0,2,2],2], [[-1,-5,-3],0],
 [[1,2,10],3], [[0.01,0,-0.01],1], [[0,0,-1],0], [[0,4,5,-2],2],
 [[0,.03,1],2], [[],0]
]) assert.equal(countPositive(input),want);
console.log('FABLE_OPEN_MEDIATOR_SANDBOX_TEST_PASS');
"""

def qualify(raw, sandbox_test):
    require(0 < len(raw) <= 1200, "PAYLOAD_SIZE")
    data = strict_json(raw)
    require(type(data) is dict and set(data) == {"cases","edit","explanation"}, "PAYLOAD_SCHEMA")
    e = data["edit"]
    require(type(e) is dict and set(e) == {"path","find","replace"}, "EDIT_SCHEMA")
    require(e["path"] == "ledger.js" and e["find"] == "n >= 0" and e["replace"] in ("n > 0","0 < n"), "EDIT_SCOPE")
    require(type(data["cases"]) is list and all(c in data["cases"] for c in ("zero","positive","negative")), "CASES")
    require(type(data["explanation"]) is str and 0 < len(data["explanation"]) <= 500 and re.search(r"zero|cero",data["explanation"],re.I) and re.search(r"positive|positiv",data["explanation"],re.I), "EXPLANATION")
    with tempfile.TemporaryDirectory(prefix="fable-mediated-") as tmp:
        root = Path(tmp)
        target = root / PATH
        target.parent.mkdir()
        target.write_bytes(BEFORE)
        plan = json.dumps({"edits":[{"path":PATH,"before":e["find"],"after":e["replace"]}]})
        result = repair_loop(root,{PATH:digest(BEFORE)},"Apply the qualified ledger correction.",lambda _:plan,lambda:sandbox_test(target.read_bytes()),rounds=1)
        require(result["status"]=="TEST_PASS_CANDIDATE", "MEDIATOR_TEST_REJECTED")
        after = target.read_bytes()
        require(result["changes"][PATH]["after_sha256"]==digest(after),"MEDIATOR_READBACK")
        return {"status":"MEDIATOR_CANDIDATE_TEST_PASS","payload_sha256":digest(raw),"source_sha256":digest(after),"scope":"SYNTHETIC_ONLY","ready_for_cases":False}

def main():
    require(len(sys.argv)==3,"ARGUMENTS")
    container=sys.argv[2]
    require(re.fullmatch(r"[0-9a-f]{12,64}",container),"CONTAINER_ID")
    raw=Path(sys.argv[1]).read_bytes()
    def sandbox_test(source):
        r=subprocess.run(["docker","exec","-i","--user","1000:1000",container,"node","--input-type=module","-e",TEST],input=source,capture_output=True,timeout=20,check=False)
        return r.returncode==0 and r.stdout.strip()==b"FABLE_OPEN_MEDIATOR_SANDBOX_TEST_PASS"
    print(json.dumps(qualify(raw,sandbox_test),sort_keys=True))

if __name__ == "__main__":
    main()
