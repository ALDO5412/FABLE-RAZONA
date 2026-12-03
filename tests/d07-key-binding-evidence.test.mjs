import test from "node:test";
import assert from "node:assert/strict";
import {sealAtRest,openAtRest} from "../src/at-rest.js";
const keys={synthetic_key_a:"11".repeat(32),synthetic_key_b:"22".repeat(32)};
const context="D07:synthetic:binding",value={synthetic:true,marker:"TEST_ONLY"};
test("positive: synthetic key A encrypts and decrypts",async()=>{const c=await sealAtRest(value,keys.synthetic_key_a,context);assert.deepEqual(await openAtRest(c,keys.synthetic_key_a,context),value);assert.ok(!c.includes("TEST_ONLY"));});
test("negative: wrong key B is rejected",async()=>{const c=await sealAtRest(value,keys.synthetic_key_a,context);await assert.rejects(openAtRest(c,keys.synthetic_key_b,context),/AT_REST_DENIED/);});
test("negative: tampering is rejected",async()=>{const e=JSON.parse(await sealAtRest(value,keys.synthetic_key_a,context));const b=Buffer.from(e.data,"base64");b[0]^=1;e.data=b.toString("base64");await assert.rejects(openAtRest(JSON.stringify(e),keys.synthetic_key_a,context),/AT_REST_DENIED/);});
test("negative: incorrect AAD is rejected",async()=>{const c=await sealAtRest(value,keys.synthetic_key_a,context);await assert.rejects(openAtRest(c,keys.synthetic_key_a,context+":other"),/AT_REST_DENIED/);});
