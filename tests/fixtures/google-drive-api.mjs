import assert from 'node:assert/strict';
import {GoogleDriveMemoryStorage, GoogleDriveTransport} from '../../src/d07-google-drive.mjs';
import {sealAtRest,openAtRest} from '../../src/at-rest.js';
export const binding = {case_id:'TEST-CASE',state_id:'TEST-STATE',file_id:'doc1',tab_id:'t1',actor_sub:'access-user'};
const key = await crypto.subtle.importKey('raw', new Uint8Array(32).fill(7), {name:'HMAC',hash:'SHA-256'}, false, ['sign','verify']);
const clone = value => structuredClone(value);
export const encryptionKey='7a'.repeat(32);
const defaultContext='D07_GOOGLE_DOCS_V2:TEST-CASE:TEST-STATE:doc1:t1';
export class MockGoogle {
  revision=1; count=0; writes=0; receipts=new Map(); calls=[];
  encryptionKey=encryptionKey; encryptionContext=defaultContext;
  state={schema_version:2,case_id:'TEST-CASE',state_id:'TEST-STATE',logical_revision:0,created_at:'2026-10-23T00:00:00Z',content:{},operations:[],preserve:'keep'};
  async docText(){
    const current=JSON.stringify(this.state);
    if(this.cachedPlain!==current){
      if(!this.pendingCipher || this.pendingPlain!==current){
        this.pendingPlain=current;
        this.pendingCipher=sealAtRest(this.state,this.encryptionKey,this.encryptionContext).then(cipher=>{
          if(this.pendingPlain===current){this.cachedPlain=current;this.cachedCipher=cipher;}
          return cipher;
        });
      }
      return this.pendingCipher;
    }
    return this.cachedCipher;
  }
  async fetch(url, options={}) {
    this.calls.push({url,options});
    assert.equal(options.redirect,'manual');
    const u=new URL(url), path=u.pathname;
    const reply=(value,status=200)=>new Response(JSON.stringify(value),{status});
    if(this.denied)return reply({},403);
    if(path.endsWith('/files/doc1'))return reply({id:'doc1',mimeType:'application/vnd.google-apps.document',trashed:false,capabilities:{canEdit:true}});
    if(path.endsWith('/documents/doc1')) {
      assert.equal(u.searchParams.get('includeTabsContent'),'true');
      // Synthetic legacy/invalid Docs read fixture; no write or remote Google mutation.\n      const text=(this.rawDocumentText ?? await this.docText())+'\n';
      const tabs=[{tabProperties:{tabId:this.tabId||'t1'},documentTab:{body:{content:[{endIndex:1,sectionBreak:{}},{startIndex:1,endIndex:text.length+1,paragraph:{elements:[{startIndex:1,endIndex:text.length+1,textRun:{content:text}}]}}]}}}];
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
      // Reserve native revision synchronously after CAS: concurrent requests cannot both win.
      const previousText=await this.docText();
      if(body.writeControl.requiredRevisionId!=='r'+this.revision)return reply({},400);
      this.revision++;
      const [del,insert]=body.requests;
      assert.equal(del.deleteContentRange.range.endIndex,previousText.length+1);
      assert.equal(insert.insertText.location.tabId,this.tabId||'t1');
      this.lastBatchText=insert.insertText.text;
      this.state=await openAtRest(insert.insertText.text,this.encryptionKey,this.encryptionContext);
      this.cachedPlain=JSON.stringify(this.state);this.cachedCipher=insert.insertText.text;
      this.writes++;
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
    return new GoogleDriveMemoryStorage({transport:new GoogleDriveTransport({accessToken:async()=>'mock-token',fetcher:this.fetch.bind(this)}),binding,receiptKey:key,encryptionKey,...overrides});
  }
}
