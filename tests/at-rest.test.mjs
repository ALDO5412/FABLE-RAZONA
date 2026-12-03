import test from "node:test";
import assert from "node:assert/strict";
import {sealAtRest,openAtRest,privateIndex} from "../src/at-rest.js";
test("AES-256-GCM: randomized ciphertext, correct key, AAD binding, wrong key and bit tampering fail closed",async()=>{
 const secret="11".repeat(32),value={actor:"PRIVATE-IDENTITY",operation:"PRIVATE-OPERATION"};
 const a=await sealAtRest(value,secret,"KV:record"),b=await sealAtRest(value,secret,"KV:record");
 assert.notEqual(a,b);assert.ok(!a.includes("PRIVATE"));
 assert.deepEqual(await openAtRest(a,secret,"KV:record"),value);
 for(const [key,context] of [["22".repeat(32),"KV:record"],[secret,"KV:other"],["", "KV:record"],["11","KV:record"]])
  await assert.rejects(openAtRest(a,key,context),/AT_REST_DENIED/);
 for(let i=0;i<32;i++){
  const e=JSON.parse(a),bytes=Buffer.from(e.data,"base64");bytes[i%bytes.length]^=1;
  e.data=bytes.toString("base64");
  await assert.rejects(openAtRest(JSON.stringify(e),secret,"KV:record"),/AT_REST_DENIED/);
 }
 await assert.rejects(openAtRest(JSON.stringify(value),secret,"KV:record"),/AT_REST_DENIED/);
 assert.notEqual(await privateIndex("identity",secret,"one"),await privateIndex("identity",secret,"two"));
});
