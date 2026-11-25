import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const token=process.env.CLOUDFLARE_API_TOKEN;
if(!token)throw Error('ACCESS_BLOCKED: CLOUDFLARE_API_TOKEN absent');
const account=process.env.CLOUDFLARE_ACCOUNT_ID;
assert.match(account||'',/^[a-f0-9]{32}$/);
const model='@cf/baai/bge-small-en-v1.5';
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const texts=['medical research and clinical trials','medical research and clinical trials','mountain bicycle repair'];
async function infer(text){
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+account+'/ai/run/'+model,{method:'POST',redirect:'error',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({text:[text]}),signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error('INFERENCE_HTTP_'+r.status);
 const j=await r.json();
 if(j.success!==true)throw Error('PROVIDER_REJECTED');
 const v=j.result?.data?.[0];
 assert.ok(Array.isArray(v)&&v.length===384&&v.every(Number.isFinite));
 console.log(JSON.stringify({model,status:r.status,input_sha256:hash(text),vector_sha256:hash(v),dimensions:v.length,request_id:r.headers.get('cf-ray')}));
 return v;
}
const [a,b,c]=await Promise.all(texts.map(infer));
const cos=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0)/(Math.hypot(...x)*Math.hypot(...y));
const repeat=cos(a,b),different=cos(a,c);
assert.ok(repeat>0.999&&repeat>different);
console.log(JSON.stringify({real_inference:true,repeat_similarity:repeat,unrelated_similarity:different}));
