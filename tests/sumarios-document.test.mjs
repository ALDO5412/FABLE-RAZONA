import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {observeSyntheticDriveFile} from '../.test-build/memory-v2/sumarios-document.js';
const fixture={schema:'FABLE_FS_DOCUMENT_FIXTURE_V1',case_id:'TEST-FS-0001',evidence_id:'TEST-EVID-0001',synthetic:true};
const raw=JSON.stringify(fixture);
const expected={case_id:fixture.case_id,evidence_id:fixture.evidence_id,file_id:'synthetic_file_001',expected_sha256:createHash('sha256').update(raw).digest('hex')};
function provider({body=raw,patch={},changed=false}={}){
 let reads=0;
 return async(id,mode)=>{
 assert.equal(id,expected.file_id);
 if(mode==='media')return new Response(body);
 reads++;
 return Response.json({id,trashed:false,mimeType:'application/json',version:changed&&reads>1?'2':'1',size:String(Buffer.byteLength(body)),appProperties:{project:'FABLE-RAZONA',namespace:'TEST',case_id:fixture.case_id,evidence_id:fixture.evidence_id},...patch});
 };
}
test('FS document observes bytes and never asserts authenticity',async()=>{
 const r=await observeSyntheticDriveFile(provider(),expected);
 assert.equal(r.observed_sha256,expected.expected_sha256);
 assert.equal(r.integrity_match,true);assert.equal(r.document_authenticity_verified,false);assert.equal(r.ready_for_cases,false);
});
test('FS document denies wrong scope, changed version, hash mismatch and unsupported types',async()=>{
 await assert.rejects(observeSyntheticDriveFile(provider({changed:true}),expected),/DRIVE_REVISION_CHANGED/);
 await assert.rejects(observeSyntheticDriveFile(provider({body:raw+' '}),expected),/DRIVE_HASH_MISMATCH/);
 await assert.rejects(observeSyntheticDriveFile(provider({patch:{trashed:true}}),expected),/DRIVE_METADATA_MISMATCH/);
 await assert.rejects(observeSyntheticDriveFile(provider({patch:{mimeType:'application/vnd.google-apps.document'}}),expected),/DRIVE_METADATA_MISMATCH/);
 await assert.rejects(observeSyntheticDriveFile(provider({patch:{appProperties:{project:'FABLE-RAZONA',namespace:'TEST',case_id:'TEST-FS-0002',evidence_id:fixture.evidence_id}}}),expected),/DRIVE_METADATA_MISMATCH/);
 await assert.rejects(observeSyntheticDriveFile(provider(),{...expected,case_id:'REAL-0001'}),/INVALID_DOCUMENT_REFERENCE/);
});
