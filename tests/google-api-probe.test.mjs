import test from "node:test";
import assert from "node:assert/strict";
import {probeGoogleApis} from "../scripts/google-api-probe.mjs";
test("read-only probes distinguish service disabled and missing resource without reflecting provider data",async()=>{
 const calls=[];
 const result=await probeGoogleApis("synthetic-private-token",async(url,init)=>{
  calls.push({url,init});
  return new Response(JSON.stringify({error:{message:"synthetic-private-provider-data",details:[{reason:"SERVICE_DISABLED",metadata:{consumer:"private"}}],errors:[{reason:"PRIVATE_SECRET"}]}}),{status:url.includes("docs.googleapis")?403:404});
 });
 assert.equal(result.docs.http_status,403);
 assert.deepEqual(result.docs.reasons,["SERVICE_DISABLED"]);
 assert.equal(result.drive.availability,"REACHABLE_RESOURCE_NOT_FOUND");
 for(const {url,init} of calls){assert.equal(init.method,"GET");assert.ok(url.includes("FABLE-TEST-API-PROBE-NONEXISTENT"));assert.equal(init.redirect,"manual");}
 assert.ok(!JSON.stringify(result).includes("private"));
 assert.ok(!JSON.stringify(result).includes("PRIVATE_SECRET"));
});
test("malformed provider bodies remain sanitized",async()=>{
 const result=await probeGoogleApis("synthetic",async()=>new Response("private non-JSON",{status:403}));
 assert.deepEqual(result.docs,{http_status:403,availability:"NOT_CONFIRMED"});
});
