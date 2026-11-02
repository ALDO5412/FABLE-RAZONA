#!/usr/bin/env node
// Read-only unauthenticated Access probe. Never sends credentials or writes cases.
const url=process.argv[2];
if(!url || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(url)){console.error('Usage: node scripts/e2e-production-readonly.js https://your-approved-hostname');process.exit(2)}
const base=new URL(url);if(base.username||base.password||base.search||base.hash){console.error('INVALID_URL');process.exit(2)}
try{
  const res=await fetch(base,{method:'GET',redirect:'manual',headers:{accept:'text/html'},signal:AbortSignal.timeout(12000)});
  const location=res.headers.get('location')||'';
  const provider=/\.cloudflareaccess\.com(?:\/|$)/i.test(location);
  const isDeny=[401,403].includes(res.status);
  console.log(JSON.stringify({status:res.status,access_redirect:provider,denied_without_identity:isDeny,content_disclosed:false,checked_host:base.hostname}));
  if(provider||isDeny){console.log('PASS: unauthenticated request was redirected to Access or denied; does NOT certify authorized login, D06/D07, receipt, AES, or domain protection completeness.');}
  else{console.error('FAIL: no verified Access interception or denial');process.exitCode=1}
}catch(e){console.error('INCONCLUSIVE: request failed; no protection claim');process.exitCode=2}
