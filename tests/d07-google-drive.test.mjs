import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {GoogleDriveMemoryStorage, GoogleDriveTransport, DriveStorageError} from '../src/d07-google-drive.mjs';

import {MockGoogle,binding} from './fixtures/google-drive-api.mjs';
const request=(operation_id='op1',revision=0,content={value:'🦊'})=>({operation_id,expected_native_revision:'r'+(revision+1),expected_logical_revision:revision,content});
const code=name=>e=>e instanceof DriveStorageError && e.code===name;

test('Docs CAS, canonical receipt and fresh read survive a new provider',async()=>{
  const g=new MockGoogle();const receipt=await g.provider().write(request());
  assert.equal(receipt.payload.status,'PASS_READBACK');assert.equal(g.writes,1);
  assert.equal(g.state.preserve,'keep');assert.equal(g.state.created_at,'2026-10-23T00:00:00Z');
  const fresh=await g.provider().read();assert.equal(fresh.native_revision,'r2');assert.equal(fresh.state.content.value,'🦊');
  assert.equal(receipt.payload.snapshot_representation,'DOCS_SINGLE_TAB_TEXT_UTF8_V1');
});
test('historical replay after another write returns original receipt without mutation',async()=>{
  const g=new MockGoogle();const first=await g.provider().write(request());await g.provider().write(request('op2',1,{value:2}));
  assert.deepEqual(await g.provider().write(request()),first);assert.equal(g.writes,2);
  await assert.rejects(g.provider().write(request('op1',0,{value:3})),code('OPERATION_CONFLICT'));
});
test('two concurrent writers have one CAS winner',async()=>{
  const g=new MockGoogle();const results=await Promise.allSettled([g.provider().write(request('a')),g.provider().write(request('b'))]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(g.writes,1);
  assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
});
test('manual edit between read and write fails native CAS',async()=>{
  const g=new MockGoogle();g.externalRace=true;
  await assert.rejects(g.provider().write(request()),code('GOOGLE_CONFLICT'));assert.equal(g.writes,0);
});
test('timeout before CAS can retry; timeout after CAS reconciles without second effect',async()=>{
  for(const flag of ['beforeCasTimeout','afterCasTimeout']){
    const g=new MockGoogle();g[flag]=true;
    await assert.rejects(g.provider().write(request()),code('GOOGLE_RESULT_UNKNOWN'));
    await g.provider().write(request());assert.equal(g.writes,1);
  }
});
test('missing receipt blocks new writes and reads, same operation recovers after restart',async()=>{
  const g=new MockGoogle();g.receiptUnavailable=true;
  await assert.rejects(g.provider().write(request()),code('RECEIPT_PENDING'));
  await assert.rejects(g.provider().write(request('op2',1)),code('RECEIPT_PENDING'));
  await assert.rejects(g.provider().read(),code('RECEIPT_PENDING'));
  g.receiptUnavailable=false;await g.provider().write(request());assert.equal(g.writes,1);
});
test('lost receipt response reconciles the exact preassigned ID',async()=>{
  const g=new MockGoogle();g.lostReceiptReply=true;await g.provider().write(request());
  assert.equal(g.receipts.size,1);assert.equal(g.writes,1);
});
test('corrupted receipt and altered state are never served as verified',async()=>{
  const g=new MockGoogle();await g.provider().write(request());
  g.state.content.value='external edit';await assert.rejects(g.provider().read(),code('UNATTESTED_STATE'));
  await assert.rejects(g.provider().write(request('op2',1)),code('UNATTESTED_STATE'));
  g.receipts.get('receipt1').signature='0'.repeat(64);
  await assert.rejects(g.provider().read(),code('INVALID_RECEIPT'));
});
test('wrong case, unexpected tab, revoked permission and bad readback fail closed',async()=>{
  const g=new MockGoogle();g.state.case_id='TEST-OTHER';await assert.rejects(g.provider().read(),code('STATE_IDENTITY'));
  g.state.case_id='TEST-CASE';g.extraTab=true;await assert.rejects(g.provider().read(),code('INCOMPLETE_DOC'));
  g.extraTab=false;g.denied=true;await assert.rejects(g.provider().read(),code('GOOGLE_ACCESS_DENIED'));
  g.denied=false;g.corruptReadback=true;await assert.rejects(g.provider().write(request()),code('STATE_READBACK_MISMATCH'));
  assert.equal(g.receipts.size,0);
});
test('real cases, missing tokens and invalid requests are blocked locally',async()=>{
  const g=new MockGoogle();assert.throws(()=>g.provider({binding:{...binding,case_id:'RE1010'}}),code('INVALID_TEST_BINDING'));
  await assert.rejects(g.provider().write({...request(),expected_native_revision:null}),code('INVALID_WRITE'));
  const transport=new GoogleDriveTransport({accessToken:async()=>null,fetcher:()=>assert.fail('network call')});
  await assert.rejects(transport.doc('doc1'),code('GOOGLE_AUTH_REQUIRED'));
});

test('partial native content and changed preserved fields on recovery are rejected',async()=>{
  const g=new MockGoogle();g.partial=true;await assert.rejects(g.provider().read(),code('UNEXPECTED_DOC_CONTENT'));
  g.partial=false;g.afterCasTimeout=true;
  await assert.rejects(g.provider().write(request()),code('GOOGLE_RESULT_UNKNOWN'));
  g.state.preserve='external edit';
  await assert.rejects(g.provider().write(request()),code('RECONCILIATION_REQUIRED'));
  assert.equal(g.receipts.size,0);assert.equal(g.writes,1);
});

test('pending receipt cannot attest content and ledger hashes edited together after a lost CAS reply',async()=>{
  const g=new MockGoogle();g.afterCasTimeout=true;
  await assert.rejects(g.provider().write(request()),code('GOOGLE_RESULT_UNKNOWN'));
  g.state.content={value:'synthetic: tampered after commit'};
  g.state.operations[0].content_sha256=createHash('sha256').update(JSON.stringify(g.state.content)).digest('hex');
  await assert.rejects(g.provider().write(request()),code('INVALID_WRITE_INTENT'));
  assert.equal(g.receipts.size,0);assert.equal(g.writes,1);
});

test('pending receipt authenticates preserved fields, actor, timestamps and the full ledger',async()=>{
  const sha=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const edits=[
    state=>{state.preserve='synthetic: changed';
      const {content,operations,logical_revision,updated_at,...fields}=state;
      state.operations[0].preserved_fields_sha256=sha(fields);},
    state=>{state.operations[0].actor_sub='synthetic: forged actor';},
    state=>{state.updated_at='synthetic: forged time';},
    state=>{state.operations[0].saved_at='synthetic: forged time';},
    state=>{state.operations[0].extra='synthetic: untrusted ledger field';},
  ];
  for(const edit of edits){
    const g=new MockGoogle();g.afterCasTimeout=true;
    await assert.rejects(g.provider().write(request()),code('GOOGLE_RESULT_UNKNOWN'));
    edit(g.state);
    await assert.rejects(g.provider().write(request()),code('INVALID_WRITE_INTENT'));
    assert.equal(g.receipts.size,0);assert.equal(g.writes,1);
  }
});

test('unsigned legacy pending writes are quarantined instead of silently certified',async()=>{
  const g=new MockGoogle();g.afterCasTimeout=true;
  await assert.rejects(g.provider().write(request()),code('GOOGLE_RESULT_UNKNOWN'));
  delete g.state.operations[0].intent_signature;
  await assert.rejects(g.provider().write(request()),code('RECONCILIATION_REQUIRED'));
  assert.equal(g.receipts.size,0);assert.equal(g.writes,1);
});

test('legacy completed operations keep their trusted receipts and accept subsequent signed writes',async()=>{
  const g=new MockGoogle(),provider=g.provider();
  const first=await provider.write(request());
  // Simulate a legacy writer with the same trusted test key, before intent signatures existed.
  delete g.state.operations[0].intent_signature;
  const {intent_signature,...payload}=first.payload;
  payload.snapshot_sha256=(await provider.snapshot()).snapshot_sha256;
  const legacyReceipt=await provider.sign(payload);
  g.receipts.set(first.payload.receipt_file_id,legacyReceipt);
  assert.equal((await g.provider().read()).state.content.value,'🦊');
  assert.deepEqual(await g.provider().write(request()),legacyReceipt);
  await g.provider().write(request('op2',1,{value:2}));
  assert.equal((await g.provider().read()).state.content.value,2);
  assert.equal(g.writes,2);
});

test('write intent uses a separate signature domain and is bound to its Drive file',async()=>{
  const g=new MockGoogle();g.afterCasTimeout=true;
  await assert.rejects(g.provider().write(request()),code('GOOGLE_RESULT_UNKNOWN'));
  const provider=g.provider();
  const snapshot=await provider.snapshot(),signature=g.state.operations[0].intent_signature;
  await provider.verify({payload:provider.intentPayload(snapshot.state),signature});
  const foreign=g.provider({binding:{...binding,file_id:'other-doc'}});
  await assert.rejects(foreign.verify({payload:foreign.intentPayload(snapshot.state),signature}),code('INVALID_RECEIPT'));
  await assert.rejects(provider.verify({payload:{...provider.intentPayload(snapshot.state),purpose:'PASS_READBACK'},signature}),code('INVALID_RECEIPT'));
});

test('Docs persistence contains only AES-GCM envelope, never synthetic plaintext',async()=>{
  const g=new MockGoogle();
  await g.provider().write(request('encrypted',0,{sensitive:'SYNTHETIC-CONFIDENTIAL-CONTENT'}));
  const stored=await g.docText();
  assert.equal(stored.includes('SYNTHETIC-CONFIDENTIAL-CONTENT'),false);
  const envelope=JSON.parse(stored);
  assert.equal(envelope.alg,'A256GCM');
  assert.equal(envelope.v,1);
  assert.equal((await g.provider().read()).state.content.sensitive,'SYNTHETIC-CONFIDENTIAL-CONTENT');
});
test('Docs provider refuses missing encryption key and wrong decryption key',async()=>{
  const g=new MockGoogle();
  assert.throws(()=>g.provider({encryptionKey:undefined}),code('MEMORY_ENCRYPTION_REQUIRED'));
  await g.provider().write(request());
  await assert.rejects(g.provider({encryptionKey:'8b'.repeat(32)}).read(),code('MEMORY_DECRYPTION_FAILED'));
});
test('tampered encrypted Docs envelope fails closed',async()=>{
  const g=new MockGoogle();await g.provider().write(request());
  const ciphertext=await g.docText();
  const envelope=JSON.parse(ciphertext);
  envelope.data=envelope.data.slice(0,-4)+'AAAA';
  g.cachedCipher=JSON.stringify(envelope);
  await assert.rejects(g.provider().read(),code('MEMORY_DECRYPTION_FAILED'));
});

test('outbound Google Docs batchUpdate contains ciphertext and no plaintext markers',async()=>{
  const g=new MockGoogle();
  const marker='SYNTHETIC-SECRET-DO-NOT-PERSIST';
  await g.provider().write(request('ciphertext-wire',0,{marker}));
  const batch=g.calls.find(c=>c.url.includes('documents/doc1:batchUpdate'));
  assert.ok(batch,'Google Docs batchUpdate was called');
  assert.ok(g.lastBatchText,'fixture captured the persisted text');
  assert.equal(batch.options.body.includes(marker),false);
  assert.equal(g.lastBatchText.includes(marker),false);
  const envelope=JSON.parse(g.lastBatchText);
  assert.deepEqual(Object.keys(envelope).sort(),['alg','data','iv','v']);
  assert.equal(envelope.alg,'A256GCM');
  assert.equal(typeof envelope.data,'string');
  assert.equal((await g.provider().read()).state.content.marker,marker);
});
test('encrypted Docs snapshot remains bound to signed receipt after two writes and restart',async()=>{
  const g=new MockGoogle();
  const first=await g.provider().write(request('receipt-first',0,{value:'one'}));
  assert.equal(first.payload.status,'PASS_READBACK');
  assert.equal(first.payload.snapshot_sha256,(await g.provider().snapshot()).snapshot_sha256);
  const second=await g.provider().write(request('receipt-second',1,{value:'two'}));
  const after=await g.provider().read();
  assert.equal(after.state.content.value,'two');
  assert.equal(second.payload.snapshot_sha256,after.snapshot_sha256);
  assert.equal(second.payload.snapshot_representation,'DOCS_SINGLE_TAB_TEXT_UTF8_V1');
  assert.equal(g.receipts.size,2);
  assert.equal(g.writes,2);
});
test('wrong AAD binding cannot decrypt existing Docs ciphertext',async()=>{
  const g=new MockGoogle();
  await g.provider().write(request('aad-bound',0,{value:'synthetic'}));
  const foreign=g.provider({binding:{...binding,state_id:'TEST-OTHER'}});
  await assert.rejects(foreign.read(),code('MEMORY_DECRYPTION_FAILED'));
});
test('invalid encryption key fails before any Google API access',async()=>{
  const g=new MockGoogle();
  assert.throws(()=>g.provider({encryptionKey:'not-a-hex-key'}),code('MEMORY_ENCRYPTION_REQUIRED'));
  assert.equal(g.calls.length,0);
  assert.equal(g.writes,0);
});
test('legacy plaintext Docs state is rejected rather than silently read',async()=>{
  const g=new MockGoogle();
  g.docText=async()=>JSON.stringify(g.state);
  await assert.rejects(g.provider().read(),code('LEGACY_PLAINTEXT_DOC'));
  assert.equal(g.writes,0);
});
test('encrypted state tampering is rejected without returning memory content',async()=>{
  const g=new MockGoogle();
  await g.provider().write(request('tamper-wire',0,{value:'synthetic'}));
  const envelope=JSON.parse(g.lastBatchText);
  envelope.iv='AAAAAAAAAAAAAAAA';
  g.docText=async()=>JSON.stringify(envelope);
  await assert.rejects(g.provider().read(),code('MEMORY_DECRYPTION_FAILED'));
});

test('legacy plaintext is quarantined for writes and reads without Google mutation',async()=>{
  const g=new MockGoogle();
  g.docText=async()=>JSON.stringify(g.state);
  await assert.rejects(g.provider().read(),code('LEGACY_PLAINTEXT_DOC'));
  await assert.rejects(g.provider().write(request()),code('LEGACY_PLAINTEXT_DOC'));
  assert.equal(g.writes,0);
  assert.equal(g.receipts.size,0);
});
test('malformed plaintext does not trigger legacy migration or disclosure',async()=>{
  const g=new MockGoogle();
  g.docText=async()=>'{not-json';
  await assert.rejects(g.provider().read(),code('MEMORY_DECRYPTION_FAILED'));
  assert.equal(g.writes,0);
});

test('P1: latest receipt replay rejects externally edited encrypted document after restart',async()=>{
  const g=new MockGoogle();
  const first=await g.provider().write(request('p1-replay',0,{value:'synthetic:original'}));
  assert.equal(first.payload.status,'PASS_READBACK');
  g.state.content.value='synthetic:external-edit';
  await assert.rejects(g.provider().write(request('p1-replay',0,{value:'synthetic:original'})),code('UNATTESTED_STATE'));
  await assert.rejects(g.provider().read(),code('UNATTESTED_STATE'));
  assert.equal(g.writes,1);
  assert.equal(g.receipts.size,1);
});

test('P1: historical receipt replay survives subsequent authenticated revisions',async()=>{
  const g=new MockGoogle();
  const first=await g.provider().write(request('p1-first',0,{value:'synthetic:first'}));
  await g.provider().write(request('p1-second',1,{value:'synthetic:second'}));
  assert.deepEqual(await g.provider().write(request('p1-first',0,{value:'synthetic:first'})),first);
  assert.equal(g.writes,2);
});
