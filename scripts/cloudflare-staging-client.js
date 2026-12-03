import {createHash} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
export const ACCOUNT='3543787b81dd7a1931a127706f3b1848';
export const STAGING_DB='879cea9f-e821-4128-a248-e40ca24512e6';
export const STAGING_NAME='fable-razona-staging-db';
export const STAGING_KV='bb0e86b3f1044f049c3adf2bf158de5e';
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
export const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export function ensure(ok,message){if(!ok)throw Error(message);}
export class SqlFailure extends Error {constructor(details){super('D1 SQL rejection: '+details);this.details=details;}}
export async function privateFile(path,data){await writeFile(path,data,{flag:'wx',mode:0o600});}
export class StagingClient {
 constructor({token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID||ACCOUNT,fetcher=fetch,wait=sleep}={}){
  ensure(account===ACCOUNT,'Account must be the pinned staging account');ensure(typeof token==='string'&&token.length>=20,'CLOUDFLARE_API_TOKEN is missing');
  this.token=token;this.fetcher=fetcher;this.wait=wait;this.clones=new Set();this.kvClones=new Set();
 }
 async request(path,{method='GET',body,raw=false,contentType='application/json'}={}){
  ensure(path.startsWith('/d1/database')||path.startsWith('/storage/kv/namespaces'),'Unsupported API family');
  const response=await this.fetcher(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}${path}`,{
   method,redirect:'error',signal:AbortSignal.timeout(30000),headers:{authorization:`Bearer ${this.token}`,...(body===undefined?{}:{'content-type':contentType})},
   body:body===undefined?undefined:contentType==='application/json'?JSON.stringify(body):body});
  if(raw){ensure(response.ok,'Cloudflare raw read/write failed: HTTP '+response.status);return response;}
  let reply;try{reply=await response.json();}catch{throw Error('Cloudflare returned non-JSON');}
  if(!response.ok||reply.success!==true){
   const details=JSON.stringify(reply.errors||[]);
   if(path.endsWith('/query')&&![401,403,429].includes(response.status)&&/SQLITE|D1_|CONSTRAINT|CONFLICT|FORBIDDEN|IMMUTABLE|FABLE_FAULT|no such table|syntax error/i.test(details))throw new SqlFailure(details);
   throw Error('Cloudflare API failed: HTTP '+response.status);
  }
  return reply;
 }
 async assertStaging(){const r=(await this.request(`/d1/database/${STAGING_DB}`)).result;ensure((r.uuid||r.id)===STAGING_DB&&r.name===STAGING_NAME,'Staging database identity mismatch');}
 async assertKV(){const r=(await this.request(`/storage/kv/namespaces/${STAGING_KV}`)).result;ensure(r.id===STAGING_KV,'Staging KV identity mismatch');}
 assertDB(id){ensure(id===STAGING_DB||this.clones.has(id),'Unregistered database target');}
 assertClone(id){ensure(id!==STAGING_DB&&this.clones.has(id),'Destructive operations allowed only on a clone created in this process');}
 async query(id,sql,params=[]){
  this.assertDB(id);const reply=await this.request(`/d1/database/${id}/query`,{method:'POST',body:{sql,params}});
  ensure(Array.isArray(reply.result)&&reply.result.length>0,'Invalid D1 query response');
  for(const r of reply.result)if(r.success!==true)throw new SqlFailure(String(r.error||JSON.stringify(r.errors||[])));
  return reply.result;
 }
 async rows(id,sql,params=[]){return (await this.query(id,sql,params))[0].results||[];}
 async createClone(name){
  ensure(/^fable-phase6-recovery-[a-f0-9]{12}$/.test(name),'Invalid clone name');
  const r=(await this.request('/d1/database',{method:'POST',body:{name}})).result;const id=r.uuid||r.id;
  ensure(typeof id==='string'&&id!==STAGING_DB&&r.name===name,'Invalid clone identity');this.clones.add(id);return id;
 }
 async createKVClone(title){
  ensure(/^fable-phase6-recovery-[a-f0-9]{12}$/.test(title),'Invalid KV clone title');
  const r=(await this.request('/storage/kv/namespaces',{method:'POST',body:{title}})).result;
  ensure(typeof r.id==='string'&&r.id!==STAGING_KV&&r.title===title,'Invalid KV clone identity');this.kvClones.add(r.id);return r.id;
 }
 async poll(id,kind,state,body){
  const deadline=Date.now()+180000;
  for(;;){
   ensure(state.success===true&&state.status!=='error','D1 '+kind+' failed');if(state.status==='complete')return state;
   ensure(typeof state.at_bookmark==='string'&&Date.now()<deadline,'D1 '+kind+' polling timed out');await this.wait(1000);
   state=(await this.request(`/d1/database/${id}/${kind}`,{method:'POST',body:body(state.at_bookmark)})).result;
  }
 }
 async exportSQL(id){
  this.assertDB(id);const options={output_format:'polling',dump_options:{}};
  const start=(await this.request(`/d1/database/${id}/export`,{method:'POST',body:options})).result;
  const done=await this.poll(id,'export',start,b=>({...options,current_bookmark:b}));
  const url=new URL(done.result.signed_url);ensure(url.protocol==='https:','Export URL must use HTTPS');
  // Authenticated API supplies this signed URL. Never forward the API bearer.
  const response=await this.fetcher(url,{redirect:'error',signal:AbortSignal.timeout(60000)});ensure(response.ok,'SQL export download failed');
  const bytes=Buffer.from(await response.arrayBuffer());ensure(bytes.length>0&&bytes.length<=50*1024*1024,'Export empty or exceeds 50 MiB tool limit');return bytes;
 }
 async importSQL(id,bytes){
  this.assertClone(id);ensure(Buffer.isBuffer(bytes)&&bytes.length>0,'SQL bytes required');const etag=createHash('md5').update(bytes).digest('hex');
  let state=(await this.request(`/d1/database/${id}/import`,{method:'POST',body:{action:'init',etag}})).result;
  if(state.upload_url){
   const url=new URL(state.upload_url);ensure(url.protocol==='https:','Import upload URL must use HTTPS');
   const response=await this.fetcher(url,{method:'PUT',redirect:'error',signal:AbortSignal.timeout(60000),body:bytes});
   ensure(response.ok&&response.headers.get('etag')?.replaceAll('"','')===etag,'SQL upload checksum mismatch');
   state=(await this.request(`/d1/database/${id}/import`,{method:'POST',body:{action:'ingest',etag,filename:state.filename}})).result;
  }
  return this.poll(id,'import',state,b=>({action:'poll',current_bookmark:b}));
 }
 kvTarget(id,key,write=false){ensure(id===STAGING_KV||this.kvClones.has(id),'Unregistered KV target');ensure(key.startsWith('FABLE-TEST-PHASE6:')&&key.length<=200,'Only synthetic KV prefix permitted');if(write)ensure(this.kvClones.has(id)&&id!==STAGING_KV,'KV mutation only allowed in a new recovery namespace');}
 async listKeys(id){
  ensure(id===STAGING_KV||this.kvClones.has(id),'Unregistered KV namespace');let cursor,keys=[];const cursors=new Set();
  do{const q=new URLSearchParams({prefix:'FABLE-TEST-PHASE6:',limit:'1000',...(cursor?{cursor}:{})});const r=await this.request(`/storage/kv/namespaces/${id}/keys?${q}`);keys.push(...r.result);ensure(keys.length<=1000,'KV exceeds 1000-key limit');cursor=r.result_info?.cursor||null;if(cursor){ensure(!cursors.has(cursor),'Repeated KV cursor');cursors.add(cursor);}}while(cursor);
  return keys.sort((a,b)=>a.name.localeCompare(b.name));
 }
 async readKV(id,key){this.kvTarget(id,key);const r=await this.request(`/storage/kv/namespaces/${id}/values/${encodeURIComponent(key)}`,{raw:true});return Buffer.from(await r.arrayBuffer());}
 async putKV(id,record){
  this.kvTarget(id,record.name,true);ensure(!record.expiration||record.expiration>Date.now()/1000+120,'KV entry too close to expiry');
  await this.request(`/storage/kv/namespaces/${id}/bulk`,{method:'PUT',body:[{key:record.name,value:record.value_base64,base64:true,...(record.metadata===undefined?{}:{metadata:record.metadata}),...(record.expiration?{expiration:record.expiration}:{})}]});
 }
 async deleteKV(id,key){this.kvTarget(id,key,true);await this.request(`/storage/kv/namespaces/${id}/values/${encodeURIComponent(key)}`,{method:'DELETE'});}
}
