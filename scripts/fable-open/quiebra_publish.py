"""Trusted publisher for the exact real-source grant; never executes candidates."""
import base64
import datetime
import json
import os
import re
import urllib.error
import urllib.request
from quiebra_repair import BASE, PATH, BLOB, construct, git_blob
from mediator import digest, require, strict_json
from quiebra_logic import construct_logic

API="https://api.github.com/repos/ALDO5412/FABLE-RAZONA"
def api(method,endpoint,data=None,missing=False):
    req=urllib.request.Request(API+endpoint,method=method,
        data=None if data is None else json.dumps(data).encode(),
        headers={"Authorization":"Bearer "+os.environ["GH_TOKEN"],"Accept":"application/vnd.github+json","Content-Type":"application/json"})
    try:
        with urllib.request.urlopen(req,timeout=15) as r: return json.load(r)
    except urllib.error.HTTPError as exc:
        if missing and exc.code==404: return None
        raise

def main():
    require(os.environ["GITHUB_REPOSITORY"]=="ALDO5412/FABLE-RAZONA" and os.environ["GITHUB_REF"]=="refs/heads/feature/fable-agents-pr39","SCOPE")
    t=datetime.datetime.fromisoformat(os.environ["BUDGET_ATTESTED_UTC"].replace("Z","+00:00"))
    require(0<=(datetime.datetime.now(datetime.timezone.utc)-t).total_seconds()<=86400,"BUDGET_ATTESTATION")
    rid=os.environ["GITHUB_RUN_ID"]
    require(re.fullmatch(r"[0-9]{5,20}",rid),"RUN_ID")
    raw=base64.b64decode(os.environ["REPAIR_RECEIPT"],validate=True)
    require(0<len(raw)<=3000,"RECEIPT_SIZE")
    record=strict_json(raw)
    require(set(record)=={"status","base","path","blob","start","end","line","last_line","mode","function","replacement","source_sha256","ready_for_cases"} and
            record["status"]=="QUIEBRA_REAL_SOURCE_TEST_PASS" and record["base"]==BASE and record["path"]==PATH and record["blob"]==BLOB and record["ready_for_cases"] is False,"RECEIPT")
    require(record["end"]-record["start"]<12,"EXCERPT_SCOPE")
    file=api("GET","/contents/"+PATH+"?ref="+BASE)
    before=base64.b64decode(file["content"])
    require(file["sha"]==BLOB and git_blob(before)==BLOB,"BASE_BLOB")
    if record["mode"]=="logic":
        _,after,name=construct_logic(before,record["line"],record["last_line"],record["replacement"],record["start"],record["end"])
        require(name==record["function"],"FUNCTION_RECEIPT")
    else:
        require(record["mode"]=="catalog" and record["line"]==record["last_line"] and record["function"] is None,"MODE")
        _,after=construct(before,record["line"],record["replacement"],record["start"],record["end"])
    require(digest(after)==record["source_sha256"],"CANDIDATE_DIGEST")
    branch="fable-open/quiebra-repair-"+rid
    existing=api("GET","/git/ref/heads/"+branch,missing=True)
    if existing: commit=existing["object"]["sha"]
    else:
        parent_tree=api("GET","/git/commits/"+BASE)["tree"]["sha"]
        blob=api("POST","/git/blobs",{"content":base64.b64encode(after).decode(),"encoding":"base64"})["sha"]
        tree=api("POST","/git/trees",{"base_tree":parent_tree,"tree":[{"path":PATH,"mode":"100644","type":"blob","sha":blob}]})["sha"]
        commit=api("POST","/git/commits",{"message":"FABLE OPEN: tested Quiebra source candidate, run "+rid,"tree":tree,"parents":[BASE]})["sha"]
        api("POST","/git/refs",{"ref":"refs/heads/"+branch,"sha":commit})
    obj=api("GET","/git/commits/"+commit)
    require([p["sha"] for p in obj["parents"]]==[BASE],"PARENT_MISMATCH")
    changes=api("GET","/commits/"+commit)["files"]
    require(len(changes)==1 and changes[0]["filename"]==PATH and changes[0]["status"]=="modified","COMMIT_SCOPE_MISMATCH")
    require(base64.b64decode(api("GET","/contents/"+PATH+"?ref="+commit)["content"])==after,"READBACK")
    require(api("GET","/git/ref/heads/"+branch)["object"]["sha"]==commit,"REF_READBACK")
    print(json.dumps({"status":"QUIEBRA_REAL_SOURCE_COMMIT_READBACK_PASS","commit":commit,"branch":branch,"source_sha256":digest(after),"ready_for_cases":False,"scope":record["mode"].upper()+"_CANDIDATE_ONLY"}))

if __name__=="__main__": main()
