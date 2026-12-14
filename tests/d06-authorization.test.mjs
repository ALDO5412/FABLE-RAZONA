import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedAuthorization,permits} from '../.test-build/d06-authorization.js';
const now=1000;
const grant={case_id:'TEST-CASE-A',permissions:['MEMORY_READ'],issued_at:990,expires_at:1020};
const result={status:'PASS',memory_authorization:grant};
test('verified authorization binds case and operation',()=>{
 const a=verifiedAuthorization(result,now);assert.ok(a);
 assert.equal(permits(a,'TEST-CASE-A','MEMORY_READ',now),true);
 assert.equal(permits(a,'TEST-CASE-B','MEMORY_READ',now),false);
 assert.equal(permits(a,'TEST-CASE-A','MEMORY_WRITE',now),false);
 assert.equal(permits(a,'TEST-CASE-A','MEMORY_READ',1020),false);
});
test('malformed, expired, future, duplicate and excessive grants fail closed',()=>{
 for(const g of [null,{...grant,expires_at:now},{...grant,issued_at:1001},{...grant,expires_at:1100},{...grant,permissions:[]},{...grant,permissions:['MEMORY_READ','MEMORY_READ']},{...grant,permissions:['ADMIN']},{...grant,case_id:'REAL-CASE'},{...grant,permissions:['LEGAL_VALIDATE','MEMORY_READ']}])
 assert.equal(verifiedAuthorization({...result,memory_authorization:g},now),null);
 assert.equal(verifiedAuthorization({status:'PASS'},now),null);
});
test('legal decision is separate from memory access',()=>{
 const legal={...grant,permissions:['LEGAL_VALIDATE']};
 const d={outcome:'FAIL',envelope_sha256:'a'.repeat(64),output_sha256:'b'.repeat(64),sources_sha256:'c'.repeat(64)};
 const a=verifiedAuthorization({status:'PASS',memory_authorization:legal,legal_decision:d},now);
 assert.ok(a);assert.equal(a.legal_decision.outcome,'FAIL');
 assert.equal(permits(a,grant.case_id,'MEMORY_READ',now),false);
 assert.equal(verifiedAuthorization({status:'PASS',memory_authorization:legal},now),null);
 assert.equal(verifiedAuthorization({...result,legal_decision:d},now),null);
});
