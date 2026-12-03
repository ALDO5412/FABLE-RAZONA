import test from "node:test";
import assert from "node:assert/strict";
import {runStirling} from "../src/stirling-pdf.js";
const env={ENABLE_SYNTHETIC_TESTS:"true",STIRLING_PDF_URL:"https://stirling.internal.example/",STIRLING_PDF_API_KEY:"synthetic-test-key"};
const request=()=>new Request("https://fable.invalid/api/pdf/ocr",{method:"POST",headers:{"content-type":"application/pdf"},body:new TextEncoder().encode("%PDF-1.4 synthetic fixture")});
const logs={info(){},error(){}};
test("OCR success creates derived artifact without inheriting original signature",async()=>{
 const result=await runStirling(request(),env,async()=>new Response("%PDF-1.4 synthetic derived",{headers:{"content-type":"application/pdf"}}),logs);
 assert.equal(result.status,200);
 assert.equal(result.headers.get("x-fable-signature-status"),"NOT_VERIFIED");
 assert.equal(result.headers.get("x-fable-artifact-type"),"DERIVED_UNVERIFIED");
 assert.notEqual(result.headers.get("x-fable-original-sha256"),result.headers.get("x-fable-derived-sha256"));
});
test("OCR upstream failure is isolated and returns structured failure",async()=>{
 const entries=[];
 const result=await runStirling(request(),env,async()=>{throw Error("offline")},{info(){},error(x){entries.push(JSON.parse(x));}});
 assert.equal(result.status,503);
 assert.equal((await result.json()).error,"OCR_NOT_AVAILABLE");
 assert.equal(entries[0].metric,"fable_ocr_failures_total");
});
test("disabled gate prevents upstream access",async()=>{
 let called=false;
 const result=await runStirling(request(),{...env,ENABLE_SYNTHETIC_TESTS:"false"},async()=>{called=true;});
 assert.equal(result.status,503);assert.equal(called,false);
});

test("aborted upstream returns 503, emits structured metric, and next request succeeds",async()=>{
 const entries=[];
 const aborting=(_url,options)=>new Promise((_resolve,reject)=>{
  options.signal.addEventListener("abort",()=>reject(new Error("aborted")),{once:true});
  setTimeout(()=>reject(new Error("synthetic upstream timeout")),15);
 });
 const failed=await runStirling(request(),env,aborting,{info(){},error(line){entries.push(JSON.parse(line));}});
 assert.equal(failed.status,503);
 assert.equal((await failed.json()).error,"OCR_NOT_AVAILABLE");
 assert.equal(entries[0].metric,"fable_ocr_failures_total");
 const healthy=await runStirling(request(),env,async()=>new Response("%PDF-1.4 recovered",{headers:{"content-type":"application/pdf"}}),logs);
 assert.equal(healthy.status,200);
});
