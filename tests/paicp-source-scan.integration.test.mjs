import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {getPlatformProxy} from 'wrangler';
import {caseId,source,page,pending,report} from './fixtures/paicp-source-fixture.mjs';
import {paicpSourceScanStateId,startPaicpSourceScan,advancePaicpSourceScan,recoverPaicpSourceScan,save} from '../.test-build/memory-v2/service.js';

test('D1 local: version-pinned 1,131-page scan restarts, retries only failure, denies stale writer and keeps history',async()=>{
 const path=await mkdtemp(join(tmpdir(),'paicp-source-test-'));
 const p={sub:'fixture-authorized'}, outsider={sub:'fixture-unauthorized'};
 const env={RECEIPT_SECRET:'LOCAL_TEST_SOURCE_SCAN_ONLY_0123456789012',MEMORY_V2_TEST_ONLY:'true'};
 const open=()=>getPlatformProxy({configPath:'tests/fixtures/wrangler.memory-v2.toml',persist:{path},remoteBindings:false});
 const s=source(1131),stateId=await paicpSourceScanStateId(caseId,s);let px,sequence=0;
 const op=(expected_revision,state_id=stateId)=>({case_id:caseId,state_id,expected_revision,
  operation_id:'TEST-OP-SCAN-'+String(++sequence).padStart(6,'0')});
 try {
  px=await open();
  const db=px.env.DB;
  const raw=await readFile('src/memory-v2/schema.sql','utf8');
  for(const q of raw.split('\n').filter(l=>!l.trimStart().startsWith('--')).join('\n').split(/;\s*\n/).map(s=>s.trim()).filter(Boolean))
   await db.prepare(q.replace(/;$/,'')).run();
  await db.prepare("INSERT INTO cases(case_id,status) VALUES(?,'synthetic')").bind(caseId).run();
  await db.prepare('INSERT INTO grants(case_id,principal_sub) VALUES(?,?)').bind(caseId,p.sub).run();
  const e=()=>({...env,DB:px.env.DB});
  const init=op(0);await startPaicpSourceScan(e(),p,init,s);
  await assert.rejects(save(e(),p,{...op(1),value:'synthetic:forged scan'}),/INVALID_COMMAND/);
  const first=Array.from({length:16},(_,i)=>i===4?pending(5):page(i+1));
  const fcmd=op(1),fpacket=report(s,1,first);
  const firstWrite=await advancePaicpSourceScan(e(),p,fcmd,fpacket);
  await px.dispose();px=await open();
  await assert.rejects(recoverPaicpSourceScan(e(),outsider,caseId,stateId),/ACCESS_DENIED/);
  const restarted=await recoverPaicpSourceScan(e(),p,caseId,stateId);
  assert.deepEqual(restarted.progress.failedInWindow,[5]);
  assert.equal(restarted.progress.processedPages,15);
  assert.deepEqual(restarted.receipt,firstWrite.receipt);
  const again=await advancePaicpSourceScan(e(),p,fcmd,fpacket);assert.equal(again.replayed,true);
  const retry=report(s,5,[page(5)]);
  const race=await Promise.allSettled([advancePaicpSourceScan(e(),p,op(2),retry),advancePaicpSourceScan(e(),p,op(2),retry)]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.match(race.find(r=>r.status==='rejected').reason.message,/REVISION_CONFLICT/);
  let revision=3;
  for(let i=17;i<=s.physicalPages;i+=16){
   const n=Math.min(s.physicalPages-i+1,16);
   const w=await advancePaicpSourceScan(e(),p,op(revision),report(s,i,Array.from({length:n},(_,j)=>page(i+j))));
   revision=w.receipt.revision;
  }
  await px.dispose();px=await open();
  const finished=await recoverPaicpSourceScan(e(),p,caseId,stateId);
  assert.equal(finished.progress.processedPages,1131);
  assert.equal(finished.progress.unprocessedPages,0);
  assert.equal(finished.progress.enumerationComplete,true);
  assert.equal(finished.progress.documentCoverageVerified,false);
  assert.equal(finished.lastWindow.at(-1).ordinal,1131);
  const historical=await recoverPaicpSourceScan(e(),p,caseId,stateId,2);
  assert.deepEqual(historical.progress.failedInWindow,[5]);
  const changed={...s,version:'9007199254740994',sha256:'d'.repeat(64)};
  const stateChanged=await paicpSourceScanStateId(caseId,changed);
  assert.notEqual(stateId,stateChanged);
  await startPaicpSourceScan(e(),p,op(0,stateChanged),changed);
  const newScan=await recoverPaicpSourceScan(e(),p,caseId,stateChanged);
  assert.equal(newScan.progress.processedPages,0);
  assert.equal((await recoverPaicpSourceScan(e(),p,caseId,stateId)).progress.processedPages,1131);
 } finally {if(px)await px.dispose();await rm(path,{recursive:true,force:true});}
});
