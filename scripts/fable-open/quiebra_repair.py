"""FABLE OPEN: bounded real-source edit and fixed-test contract, not legal certification."""
import ast
import base64
import hashlib
import json
import pathlib
import re
import subprocess
import sys

from strict_json import StrictJSONError, strict_loads

from mediator import digest, require, Rejected, repair_loop
from quiebra_logic import construct_logic

BASE = "cab930f5b5a5be0cd82ee9a054621f3305337c4b"
PATH = "plugin-candidate/runtime/fable_runtime/quiebra.py"
BLOB = "64ce51db830f88a9d55e88d1a590c39bcf593628"
IMAGE = "python:3.12-slim-bookworm@sha256:44cf1793efa7c7a476bb0f2cff81443f4a072c90c1cb127e2924933daa3e8c64"
# First real-source grant: data-only catalog entries. No executable control changes.
ALLOWED = {"LEGAL_TAXONOMY", "OFFICIAL_SOURCES"}

def git_blob(raw):
    return hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw, usedforsecurity=False).hexdigest()

def catalog(tree, name):
    nodes = [n for n in tree.body if isinstance(n, ast.Assign)
             and len(n.targets)==1 and isinstance(n.targets[0], ast.Name)
             and n.targets[0].id==name]
    require(len(nodes)==1,"CATALOG_MISSING")
    node=nodes[0]
    v=node.value
    require(isinstance(v,ast.Call) and isinstance(v.func,ast.Name) and v.func.id=="MappingProxyType"
            and len(v.args)==1 and not v.keywords and isinstance(v.args[0],ast.Dict),"CATALOG_STRUCTURE")
    d=v.args[0]
    require(all(k is not None for k in d.keys),"CATALOG_EXPANSION")
    keys=[ast.literal_eval(k) for k in d.keys]
    require(all(type(k) is str for k in keys) and len(keys)==len(set(keys)),"CATALOG_KEYS")
    values=[ast.literal_eval(x) for x in d.values]
    def good(x): return type(x) is str or (type(x) is tuple and all(good(y) for y in x))
    require(all(good(x) for x in values),"CATALOG_VALUE")
    return node,dict(zip(keys,values))

def construct(raw, line, replacement, start, end):
    require(type(line) is int and type(start) is int and type(end) is int and 1<=start<=line<=end,"LINE_SCOPE")
    require(type(replacement) is str and 0<len(replacement.encode())<=600 and
            all(ord(c)>=32 for c in replacement),"REPLACEMENT_FORMAT")
    lines=raw.decode().splitlines(keepends=True)
    require(line<=len(lines),"LINE_SCOPE")
    old=lines[line-1].rstrip("\r\n")
    require(old!=replacement and len(old)-len(old.lstrip(" "))==len(replacement)-len(replacement.lstrip(" ")),"LINE_CHANGE")
    require(old.strip().startswith(('"',"'")),"CATALOG_ENTRY_REQUIRED")
    lines[line-1]=replacement+lines[line-1][len(old):]
    new="".join(lines).encode()
    try:
        a,b=ast.parse(raw),ast.parse(new)
        changed=[]
        for name in sorted(ALLOWED):
            na,da=catalog(a,name); nb,db=catalog(b,name)
            require(set(da)==set(db),"CATALOG_KEYS_CHANGED")
            diff=[k for k in da if da[k]!=db[k]]
            if diff:
                require(na.lineno<line<na.end_lineno and len(diff)==1,"CATALOG_SCOPE")
                changed.append(name)
            # Strip only the reviewed literal tables, compare every remaining syntax node.
            na.value.args=[ast.Constant(None)]
            nb.value.args=[ast.Constant(None)]
        require(len(changed)==1 and ast.dump(a)==ast.dump(b),"EXECUTABLE_CHANGE_DENIED")
    except (SyntaxError,ValueError,TypeError):
        raise Rejected("CATALOG_LITERAL_REJECTED") from None
    return old,new

def qualify(root, meta, raw, sandbox_test):
    require(meta["commit"]==BASE and meta["path"]==PATH and meta["blob"]==BLOB,"BASE_IDENTITY")
    source=(root/PATH).read_bytes()
    require(git_blob(source)==BLOB,"BASE_BLOB_MISMATCH")
    try: plan=strict_loads(raw)
    except (StrictJSONError,ValueError,TypeError): raise Rejected("INVALID_JSON") from None
    mode="logic" if meta.get("target")=="quiebra-acceptance" else "catalog"
    if mode=="logic":
        require(type(plan) is dict and set(plan)=={"first","last","replacement"},"SCHEMA")
        first,last=plan["first"],plan["last"]
        old,proposed,name=construct_logic(source,first,last,plan["replacement"],meta["start"],meta["end"])
    else:
        require(type(plan) is dict and set(plan)=={"line","replacement"},"SCHEMA")
        first=last=plan["line"]
        old,proposed=construct(source,first,plan["replacement"],meta["start"],meta["end"])
        name=None
    result=repair_loop(root,{PATH:digest(source)},"Reviewed source edit.",lambda _:json.dumps({"edits":[{"path":PATH,"before":old,"after":plan["replacement"]}]}),sandbox_test,rounds=1)
    if result["status"]!="TEST_PASS_CANDIDATE":
        raise Rejected(result["history"][-1]["result"])
    require((root/PATH).read_bytes()==proposed,"CANDIDATE_READBACK")
    return dict(status="QUIEBRA_REAL_SOURCE_TEST_PASS",base=BASE,path=PATH,blob=BLOB,
                start=meta["start"],end=meta["end"],line=first,last_line=last,mode=mode,function=name,
                replacement=plan["replacement"],source_sha256=digest(proposed),ready_for_cases=False)

def sandbox(root):
    runtime=(root/"plugin-candidate/runtime").resolve()
    cmd=["docker","run","--rm","--network","none","--read-only","--cap-drop","ALL",
         "--security-opt","no-new-privileges","--user","1000:1000","--memory","512m","--memory-swap","512m",
         "--pids-limit","128","--cpus","1","--tmpfs","/tmp:rw,noexec,nosuid,size=128m",
         "--mount",f"type=bind,source={runtime},target=/work,readonly","-w","/work",IMAGE,
         "python","-B","-m","unittest","test_quiebra","test_legal_adversarial","test_pjud_evidence","test_policia"]
    try:
        p=subprocess.run(cmd,capture_output=True,timeout=75,check=False)
    except subprocess.TimeoutExpired: return False
    # Never place arbitrary candidate output into the next prompt.
    counts=re.findall(rb"Ran (\d+) tests?",p.stderr)
    return p.returncode==0 and counts==[b"720"] and p.stderr.rstrip().endswith(b"OK")

def main():
    root=pathlib.Path(sys.argv[1]).resolve()
    meta=json.loads(pathlib.Path(sys.argv[2]).read_text())
    response=strict_loads(pathlib.Path(sys.argv[3]).read_text())
    try:
        m=response["meta"]; a=m["agentMeta"]
        # Audit-repair responses can be larger than qualification edits due to quoted source lines.
        require(m.get("stopReason")=="stop" and not m.get("aborted") and a["provider"]=="fable-local" and a["model"]=="fable-llama" and 1<=a["usage"]["output"]<=256 and len(response["payloads"])==1,"MODEL_ENVELOPE")
        raw=response["payloads"][0]["text"]
        require(type(raw) is str and len(raw.encode())<=1200,"MODEL_RESPONSE_SIZE")
        record=qualify(root,meta,raw,lambda:sandbox(root))
    except (Rejected,KeyError,TypeError,ValueError) as exc:
        reason=str(exc) if isinstance(exc,Rejected) else "MODEL_ENVELOPE"
        print(reason if re.fullmatch(r"[A-Z_]{1,60}",reason) else "REJECTED")
        return 42
    print(json.dumps(record,separators=(",",":")))
    return 0

if __name__=="__main__":
    sys.exit(main())
