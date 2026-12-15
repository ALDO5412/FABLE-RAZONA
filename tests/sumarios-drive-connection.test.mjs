import test from 'node:test';
import assert from 'node:assert/strict';
import {memoryScope} from '../.test-build/d06-context.mjs';
import {openSyntheticDriveReader} from '../.test-build/google-drive.js';
test('document observation needs explicit Drive and memory permissions',async()=>{
 const body={action:'fs_document_observe',case_id:'TEST-FS-0001',state_id:'TEST-FS-DOC-0001',evidence_id:'TEST-EVID-0001',operation_id:'TEST-OP-FS-0010',expected_revision:0};
 const req=new Request('https://test.invalid/v2/memory',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 assert.deepEqual(await memoryScope(req),{case_id:body.case_id,permissions:['MEMORY_READ','MEMORY_WRITE','DRIVE_READ']});
});
test('internal Drive transport refuses missing credentials and non-synthetic mode',async()=>{
 await assert.rejects(openSyntheticDriveReader({}),/DRIVE_SETUP_REQUIRED/);
 await assert.rejects(openSyntheticDriveReader({MEMORY_V2_TEST_ONLY:'true'}),/DRIVE_SETUP_REQUIRED/);
});
