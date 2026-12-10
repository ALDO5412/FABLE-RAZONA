"""Experimental checker for difference constraints; never parses laws or verifies facts."""
from hashlib import sha256
from json import dumps
import re

VERSION="5.5.0.0"
CONTRACT="FABLE-AUX-TEMPORAL/1"
IDENT=re.compile(r"[A-Z][A-Z0-9-]{0,31}")
CASE=re.compile(r"TEST-[A-Z0-9-]{4,60}")


def digest(x):
    return sha256(dumps(x,sort_keys=True,separators=(",",":"),
                        ensure_ascii=True,allow_nan=False).encode()).hexdigest()


def reject():
    raise ValueError("AUX_TEMPORAL_INVALID")


def typed(packet,scope):
    if not isinstance(scope,str) or not CASE.fullmatch(scope) or type(packet) is not dict or set(packet)!={"contract","scope","events","constraints"} or packet["scope"]!=scope or packet["contract"]!=CONTRACT:
        reject()
    ids,edges=packet["events"],packet["constraints"]
    if type(ids) is not list or not 1<=len(ids)<=64 or any(type(x) is not str or not IDENT.fullmatch(x) for x in ids) or len(set(ids))!=len(ids):
        reject()
    if type(edges) is not list or not 1<=len(edges)<=256:
        reject()
    seen=set()
    normalized=[]
    for edge in edges:
        if type(edge) is not dict or set(edge)!={"id","later","earlier","max_ticks"}:
            reject()
        key,x,y,n=(edge[k] for k in ("id","later","earlier","max_ticks"))
        if (type(key) is not str or not IDENT.fullmatch(key) or key in seen or
            type(x) is not str or type(y) is not str or x not in ids or y not in ids or
            type(n) is not int or abs(n)>10**9):
            reject()
        seen.add(key); normalized.append((key,x,y,n))
    return tuple(sorted(ids)),tuple(sorted(normalized))


def negative_cycle(nodes,edges):
    # Independent bounded test oracle for x-y<=n. Not called by the reasoning core.
    dist=dict.fromkeys(nodes,0)
    for _ in nodes:
        changed=False
        for _,x,y,n in edges:
            candidate=dist[y]+n
            if candidate<dist[x]:
                changed=True;dist[x]=candidate
        if not changed:
            return False
    return True


def run(packet,scope,*,enabled=False,timeout_ms=200,rlimit=100000):
    if enabled is not True:
        return {"status":"DISABLED","canonical_writes":False}
    nodes,edges=typed(packet,scope)
    if type(timeout_ms) is not int or not 1<=timeout_ms<=500 or type(rlimit) is not int or not 1<=rlimit<=100000:
        reject()
    from importlib.metadata import version
    if version("z3-solver")!=VERSION:
        raise RuntimeError("AUX_TEMPORAL_VERSION")
    import z3
    s=z3.Solver()
    s.set(timeout=timeout_ms,rlimit=rlimit)
    values={v:z3.Int("event_"+str(i)) for i,v in enumerate(nodes)}
    labels={}
    for i,(key,x,y,n) in enumerate(edges):
        mark=z3.Bool("constraint_"+str(i));labels[str(mark)]=key
        s.assert_and_track(values[x]-values[y]<=n,mark)
    r=s.check()
    status="UNKNOWN"
    core=[]
    if r==z3.sat:
        if negative_cycle(nodes,edges):
            raise RuntimeError("AUX_TEMPORAL_ORACLE_MISMATCH")
        status="CONSISTENT_MODEL"
    if r==z3.unsat:
        core=sorted(labels[str(mark)] for mark in s.unsat_core())
        if not core or not negative_cycle(nodes,[item for item in edges if item[0] in core]):
            raise RuntimeError("AUX_TEMPORAL_ORACLE_MISMATCH")
        status="INCONSISTENT_MODEL"
    return {"contract":CONTRACT,"component":"Z3-DIFFERENCE-CHECK/1","version":VERSION,
            "scope":scope,"input_sha256":digest([nodes,edges]),"status":status,
            "inconsistent_constraint_ids":core,"authority":"TECHNICAL_CANDIDATE",
            "verified_evidence":False,"canonical_writes":False,"ready_for_cases":False}

if __name__=="__main__":
    import argparse
    import json
    import sys
    p=argparse.ArgumentParser(description="Synthetic-only optional temporal validator")
    p.add_argument("--scope",required=True)
    p.add_argument("--enable-test",action="store_true")
    args=p.parse_args()
    if not args.enable_test:
        print(dumps(run(None,args.scope),sort_keys=True))
        raise SystemExit(0)
    raw=sys.stdin.buffer.read(65537)
    if len(raw)>65536:
        reject()
    def unique(pairs):
        d={}
        for k,v in pairs:
            if k in d:
                reject()
            d[k]=v
        return d
    packet=json.loads(raw,object_pairs_hook=unique)
    print(dumps(run(packet,args.scope,enabled=True),sort_keys=True))
