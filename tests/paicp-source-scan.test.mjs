import test from 'node:test';
import assert from 'node:assert/strict';
import {startSourceScan,advanceSourceScan,projectSourceScan,encodeScanIdentity} from '../src/memory-v2/paicp/paicp-source-scan.mjs';
import {caseId,source,page,pending,report} from './fixtures/paicp-source-fixture.mjs';
const range=(from,n)=>Array.from({length:n},(_,i)=>page(from+i));
const init=s=>startSourceScan(caseId,s);

test('scan identity is stable and bound separately to Drive version, digest, language and case',()=>{
 const s=source();
 assert.equal(encodeScanIdentity(caseId,s),encodeScanIdentity(caseId,Object.fromEntries(Object.entries(s).reverse())));
 for(const alt of [{version:'9007199254740994'},{sha256:'d'.repeat(64)},{language:'eng'}])
  assert.notEqual(encodeScanIdentity(caseId,s),encodeScanIdentity(caseId,{...s,...alt}));
 assert.notEqual(encodeScanIdentity(caseId,s),encodeScanIdentity('TEST-CASE-OTHER',s));
});
test('unknown fields, real identifiers and rounded numeric versions are denied',()=>{
 const s=source();
 for(const alt of [{version:Number(s.version)},{fileId:'actualDriveID'},{privateUrl:'https://example.com'},{sha256:s.sha256+'\n'}])
  assert.throws(()=>init({...s,...alt}),/PAICP_SCAN_SOURCE_INVALID/);
 assert.throws(()=>startSourceScan('REAL-DOSSIER',s),/PAICP_SCAN_SOURCE_INVALID/);
});
test('retry only failed ordinals and preserve recorded pages in the same window',()=>{
 const s=source(),batch=range(1,16);batch[7]=pending(8);batch[10]=page(11,{nativeTextWarning:true});
 let cursor=advanceSourceScan(init(s),report(s,1,batch));
 let p=projectSourceScan(cursor);assert.equal(p.processedPages,15);
 assert.deepEqual(p.failedInWindow,[8]);assert.deepEqual(p.pendingInWindow,[]);
 assert.throws(()=>advanceSourceScan(cursor,report(s,1,[page(1,{textSha256:'e'.repeat(64)})])),/PAICP_SCAN_RECORDED_PAGE_CONFLICT/);
 assert.throws(()=>advanceSourceScan(cursor,report(s,8,[page(8,{renderSha256:'e'.repeat(64)})])),/PAICP_SCAN_RENDER_CHANGED/);
 assert.throws(()=>advanceSourceScan(cursor,report(s,8,[pending(8)])),/PAICP_SCAN_NO_PROGRESS/);
 cursor=advanceSourceScan(cursor,report(s,8,[page(8)]));
 p=projectSourceScan(cursor);assert.equal(p.processedPages,16);assert.equal(p.qualityFlags,1);
 assert.deepEqual(p.pendingInWindow,[17,18,19]);
 cursor=advanceSourceScan(cursor,report(s,17,range(17,3)));
 p=projectSourceScan(cursor);
 assert.equal(p.processedPages,19);assert.equal(p.unprocessedPages,0);
 assert.equal(p.enumerationComplete,true);assert.equal(p.documentCoverageVerified,false);
 assert.equal(p.readyForCases,false);assert.equal(p.qualityFlags,1);
 assert.throws(()=>advanceSourceScan(cursor,report(s,17,range(17,3))),/PAICP_SCAN_ALREADY_COMPLETE/);
});
test('holes, profile changes, foreign digests, skipped windows and false accreditation all fail closed',()=>{
 const s=source(),st=init(s);
 for(const [f,p,opts] of [[1,[page(2)],{}],[17,[page(17)],{}],[1,[page(1)],{sourceSha256:'f'.repeat(64)}],
  [1,[page(1)],{language:'eng'}],[1,[page(1)],{accredited:true}]])
  assert.throws(()=>advanceSourceScan(st,{...report(s,f,p),...opts}),/PAICP_SCAN_CHUNK_MISMATCH/);
 const r=projectSourceScan(advanceSourceScan(st,report(s,3,[page(3)])));
 assert.equal(r.processedPages,1);assert.equal(r.pendingInWindow.length,15);assert.equal(r.enumerationComplete,false);
});
test('bounded cursor enumerates 20,003 distinct ordinals with constant last-window width',()=>{
 const s=source(20003);let cursor=init(s);
 for(let i=1;i<=s.physicalPages;i+=16){
  cursor=advanceSourceScan(cursor,report(s,i,range(i,Math.min(16,s.physicalPages-i+1))));
  assert(cursor.window.length<=16);assert(JSON.stringify(cursor).length<8000);
 }
 const r=projectSourceScan(cursor);
 assert.equal(r.processedPages,20003);assert.equal(r.unprocessedPages,0);assert.equal(r.readyForCases,false);
});
