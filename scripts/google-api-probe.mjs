// Read-only API availability probes against a deliberately nonexistent TEST identifier.
const targets={
 docs:"https://docs.googleapis.com/v1/documents/FABLE-TEST-API-PROBE-NONEXISTENT",
 drive:"https://www.googleapis.com/drive/v3/files/FABLE-TEST-API-PROBE-NONEXISTENT?fields=id"
};
const reasons=new Set(["SERVICE_DISABLED","ACCESS_TOKEN_SCOPE_INSUFFICIENT","BILLING_DISABLED","CONSUMER_INVALID","API_KEY_SERVICE_BLOCKED","PERMISSION_DENIED","RATE_LIMIT_EXCEEDED","QUOTA_EXCEEDED","accessNotConfigured","insufficientPermissions","forbidden","dailyLimitExceeded","rateLimitExceeded","userRateLimitExceeded","storageQuotaExceeded"]);
export async function probeGoogleApis(access,fetcher=fetch){
 const report={};
 for(const [name,url] of Object.entries(targets)){
  const response=await fetcher(url,{method:"GET",redirect:"manual",signal:AbortSignal.timeout(15000),headers:{authorization:"Bearer "+access}});
  const result={http_status:response.status,availability:response.status===404?"REACHABLE_RESOURCE_NOT_FOUND":"NOT_CONFIRMED"};
  if(!response.ok){
   try{
    const raw=await response.text();
    if(Buffer.byteLength(raw)<=16384){
     const error=JSON.parse(raw).error;
     const all=[...(error?.details||[]).map(x=>x?.reason),...(error?.errors||[]).map(x=>x?.reason)];
     result.reasons=[...new Set(all.filter(x=>reasons.has(x)))].sort();
    }
   }catch{}
  }
  report[name]=result;
 }
 return report;
}
