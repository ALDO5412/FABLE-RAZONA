import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GoogleDriveMemoryStorage, GoogleDriveTransport, DriveStorageError} from '../src/d07-google-drive.mjs';

const binding = {case_id:'TEST-CASE',state_id:'TEST-STATE',file_id:'doc1',tab_id:'t1',actor_sub:'access-user'};
const key = await crypto.subtle.importKey('raw', new Uint8Array(32).fill(7), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']);
const clone = value => structuredClone(value);
class MockGoogle {
  revision=1; count=0; writes=0; receipts=new Map(); calls=[];
  state={schema_version:2,case_id:'TEST-CASE',state_id:'TEST-STATE',logical_revision:0,created_at:'2026-10-23T00:00:00Z',content:{},operations:[],preserve:'keep'};
  async fetch(url, options={}) {
    this.calls.push({url,options});
    assert.equal(options.redirect,'error');
    const u=new URL(url), path=u.pathname;
    const reply=(value,status=200)=>new Response(JSON.stringify(value),{status});
    if(this.denied)return reply({},403);
    if(path.endsWith('/files/doc1'))return reply({id:'doc1',mimeType:'application/vnd.google-apps.document',trashed:false,capabilities:{canEdit:true}});
    if(path.endsWith('/documents/doc1')) {
      assert.equal(u.searchParams.get('includeTabsContent'),'true');
      const text=JSON.stringify(this.state)+'\n';
      const tabs=[{tabProperties:{tabId:'t1'},documentTab:{body:{content:[{startIndex:0,endIndex:1,sectionBreak:{}},{startIndex:1,endIndex:text.length+1,paragraph:{elements:[{startIndex:1,endIndex:text.length+1,textRun:{content:text}}]}}]}}}];
      if(this.extraTab)tabs.push(tabs[0]);
      if(this.partial)tabs[0].documentTab.body.content[1].paragraph.elements[0].endIndex++; 
      return reply({documentId:'doc1',revisionId:'r'+this.revision,tabs});
    }
    if(path.endsWith('/files/generateIds'))return reply({ids:['receipt'+(++this.count)]});
    if(path.endsWith('/documents/doc1:batchUpdate')) {
      const body=JSON.parse(options.body);
      assert.equal(body.writeControl.targetRevisionId,undefined);
      if(this.externalRace){this.revision++;this.externalRace=false;}
      if(body.writeControl.requiredRevisionId!=='r'+this.revision)return reply({},400);
      if(this.beforeCasTimeout){this.beforeCasTimeout=false;throw Error('timeout');}
      const [del,insert]=body.requests;
      assert.equal(del.deleteContentRange.range.endIndex,JSON.stringify(this.state).length+1);
      assert.equal(insert.insertText.location.tabId,'t1');
      this.state=JSON.parse(insert.insertText.text);this.revision++;this.writes++;
      if(this.afterCasTimeout){this.afterCasTimeout=false;throw Error('lost batch reply');}
      if(this.corruptReadback)this.state.preserve='changed';
      return reply({writeControl:{requiredRevisionId:'r'+this.revision}});
    }
    if(path==='/upload/drive/v3/files') {
      assert.equal(options.method,'POST');
      assert.equal(u.searchParams.get('uploadType'),'multipart');
      if(this.receiptUnavailable)throw Error('receipt network unavailable');
      const chunks=options.body.split('\r\n\r\n');
      const metadata=JSON.parse(chunks[1].split('\r\n--')[0]);
      const receipt=JSON.parse(chunks[2].split('\r\n--')[0]);
      if(this.receipts.has(metadata.id))return reply({},409);
      this.receipts.set(metadata.id,receipt);
      if(this.lostReceiptReply){this.lostReceiptReply=false;throw Error('lost receipt reply');}
      return reply({id:metadata.id});
    }
    if(path.startsWith('/drive/v3/files/receipt'))return this.receipts.has(path.split('/').at(-1))?reply(this.receipts.get(path.split('/').at(-1))):reply({},404);
    throw Error('unexpected mock URL '+url);
  }
  provider(overrides={}) {
    return new GoogleDriveMemoryStorage({transport:new GoogleDriveTransport({accessToken:async()=>'mock-token',fetcher:this.fetch.bind(this)}),binding,receiptKey:key,...overrides});
  }
}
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
