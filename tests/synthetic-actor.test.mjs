import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {syntheticMemory} from '../.test-build/synthetic-memory.js';

test('synthetic handler rejects missing verified subject and audits provided verified subject',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fable-audit-actor-'));let p;
 try{
  p=await getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-test.toml',persist:{path:dir},remoteBindings:false});
  const schema=(await readFile('migrations/0001_initial.sql','utf8')).split('\n').filter(l=>!l.trimStart().startsWith('--')).join('\n');
  for(const statement of schema.split(';').map(x=>x.trim()).filter(x=>x&&!x.startsWith('PRAGMA')))await p.env.FABLE_DB.prepare(statement).run();
  await p.env.FABLE_DB.prepare("INSERT INTO cases(case_id,status) VALUES('TEST-INF-A001','synthetic')").run();
  const env={FABLE_DB:p.env.FABLE_DB,ENABLE_SYNTHETIC_TESTS:'true',SYNTHETIC_AUTHORIZED_CASE_ID:'TEST-INF-A001'};
  const request=()=>new Request('https://synthetic.invalid/api/tests/synthetic-memory',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({case_id:'TEST-INF-A001',state_id:'TEST-STATE-001',value:'synthetic:verified identity',expected_version:0})});
  assert.equal((await syntheticMemory(request(),env,'')).status,401);
  assert.equal((await syntheticMemory(request(),env,'verified-jwt-sub-test-A')).status,200);
  const audit=await p.env.FABLE_DB.prepare("SELECT actor_sub FROM audit_events WHERE case_id='TEST-INF-A001' AND action='MEMORY_CREATE'").first();
  assert.equal(audit.actor_sub,'verified-jwt-sub-test-A');
 }finally{if(p)await p.dispose();await rm(dir,{recursive:true,force:true})}
});
