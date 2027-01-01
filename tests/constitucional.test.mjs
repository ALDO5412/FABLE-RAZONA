import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import ts from "typescript";
import miniflare from "miniflare";
const {Miniflare,convertV4MiniflareOptions}=miniflare;

const file=new URL("../experimental/fable-constitucional-blood/constitucional.wasm",import.meta.url);
const source=new URL("../src/constitucional-synthetic.ts",import.meta.url);
const wasm=new Uint8Array(await readFile(file));
const text=await readFile(source,"utf8");
const script=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText
  .replace("../experimental/fable-constitucional-blood/constitucional.wasm","./constitucional.wasm")
  + "\nexport default {fetch:(request,env)=>constitutionalSynthetic(request,env)};";
const url="https://example.test/api/tests/constitucional";
const flags={case_id:"TEST-CONST-0001",hechos:true,derecho:true,fuente_primaria:true,competencia:true,plazo:true,revision_humana:true};

async function run(env,body) {
  const mf=new Miniflare(convertV4MiniflareOptions({modules:[
    {type:"ESModule",path:"index.mjs",contents:script},
    {type:"CompiledWasm",path:"constitucional.wasm",contents:wasm}
  ],compatibilityDate:"2026-10-01",bindings:env}));
  try {
    const response=await mf.dispatchFetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});
    return {status:response.status,value:await response.json()};
  } finally {await mf.dispose()}
}

test("constitutional worker gate rejects disabled, non-synthetic and incomplete requests",async()=>{
  assert.equal((await run({},flags)).value.error,"DISABLED");
  assert.equal((await run({ENABLE_SYNTHETIC_TESTS:"true"},{...flags,case_id:"REAL-01"})).value.error,"SYNTHETIC_FLAGS_ONLY");
  assert.equal((await run({ENABLE_SYNTHETIC_TESTS:"true"},{...flags,hechos:"private facts"})).status,400);
});

test("worker calls Blood Wasm and never declares legal readiness",async()=>{
  const env={ENABLE_SYNTHETIC_TESTS:"true"};
  const sourceMissing=await run(env,{...flags,fuente_primaria:false});
  assert.equal(sourceMissing.value.code,3);
  assert.equal(sourceMissing.value.classification,"[ND]");
  const pending=await run(env,{...flags,revision_humana:false});
  assert.equal(pending.value.code,6);
  const complete=await run(env,flags);
  assert.equal(complete.value.code,0);
  assert.equal(complete.value.legal_conclusion,false);
  assert.equal(complete.value.ready_for_cases,false);
  assert.equal(complete.value.source_verification,"DECLARED_BY_CALLER");
});
