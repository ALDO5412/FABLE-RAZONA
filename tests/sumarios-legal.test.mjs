import test from 'node:test';
import assert from 'node:assert/strict';
import {FS_SOURCE_REGISTRY,legalSourceReview} from '../.test-build/memory-v2/sumarios-legal.js';
test('official discovery registry cannot promote a source to verified authority',()=>{
 assert.equal(FS_SOURCE_REGISTRY.length,4);
 const r=legalSourceReview(['EA','KARIN','UNKNOWN'],'2026-12-14');
 assert.equal(r.status,'ABSTAIN');assert.equal(r.legal_authorities_verified,false);
 assert.equal(r.sources[0].status,'ARTICLE_VERSION_UNVERIFIED');
 assert.equal(r.sources[2].status,'UNKNOWN_AUTHORITY');
 assert.equal(r.sources[2].url,null);
});
test('legal discovery rejects duplicate authorities and invalid dates',()=>{
 for(const date of ['2026-02-30','2026-13-01','2026-2-1'])assert.throws(()=>legalSourceReview(['EA'],date));
 assert.throws(()=>legalSourceReview(['EA','EA'],'2026-12-14'));
 assert.throws(()=>legalSourceReview([{id:'EA',verified:true}],'2026-12-14'));
});
