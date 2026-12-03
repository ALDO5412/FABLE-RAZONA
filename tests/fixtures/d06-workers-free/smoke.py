import hashlib,hmac,json,time,urllib.request,urllib.error
from pathlib import Path
from fable_runtime.core import canonical
now=time.time()
ctx=dict(request_sha256="a"*64,principal_sub="synthetic",nonce="local-smoke-nonce",policy_version="4.3.2-rc.1",policy_sha256=hashlib.sha256(Path("policy.json").read_bytes()).hexdigest(),verifier_version="d06-2")
grant=dict(case_id="TEST-D06-FREE",permissions=["LEGAL_VALIDATE"],issued_at=now,expires_at=now+55)
payload={k:v for k,v in ctx.items() if k!="nonce"}
payload.update(issued_at=now,expires_at=now+55,memory_authorization=grant,envelope={"case_id":grant["case_id"],"output":{"claims":[]},"legal_citations":[]})
signed=json.dumps(dict(payload=payload,signature=hmac.new(b"S"*32,canonical(payload),hashlib.sha256).hexdigest()))
valid=json.dumps(dict(ctx,token=signed)).encode()
def call(data, auth):
    req=urllib.request.Request("http://127.0.0.1:8891",data=data,headers={"Content-Type":"application/json",**({"Authorization":"Bearer "+auth} if auth else {})})
    try:
      with urllib.request.urlopen(req,timeout=10) as res:return res.status,json.load(res)
    except urllib.error.HTTPError as ex:return ex.code,json.load(ex)
tests=[("missing transport credential",valid,None,401),("invalid JSON",b"{","T"*32,403),("authenticated legal rejection",valid,"T"*32,200),("oversize",b" "*(524288+1),"T"*32,403)]
for name,body,key,want in tests:
  status,result=call(body,key)
  print(f"{name}: HTTP {status}, disposition={result.get('legal_decision',{}).get('outcome',result.get('status'))}",flush=True)
  assert status==want, (name,status,result)
  if want==200: assert result["legal_decision"]["outcome"]=="FAIL" and result["nonce"]==ctx["nonce"] and result["memory_authorization"]==grant
