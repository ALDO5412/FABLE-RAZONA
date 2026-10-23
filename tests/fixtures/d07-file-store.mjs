// TEST ONLY: durable local implementation of the gateway contract, never a Drive substitute for cases.
import fs from 'node:fs';
import {join,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
export class FileMemoryGateway {
 constructor(root){this.root=resolve(root);fs.mkdirSync(this.root,{recursive:true});this.calls=0;this.writes=0;this.failReceiptOnce=false;this.corruptAfterWrite=false;this.capabilities={kind:'LOCAL_SYNTHETIC',compareAndSwap:true,durableReceipts:true};}
 path(file){if(!/^TEST-[A-Z0-9-]{1,100}$/.test(file))throw Error('invalid test identity');return join(this.root,file+'.json');}
 load(file){const p=this.path(file);return fs.existsSync(p)?JSON.parse(fs.readFileSync(p,'utf8')):{current:null,receipts:{}};}
 transaction(file,callback){
  const p=this.path(file),lock=p+'.lock';let handle;
  try{handle=fs.openSync(lock,'wx');}catch(e){if(e.code==='EEXIST')throw Object.assign(Error('conflict'),{status:409});throw e;}
  const tmp=p+'.'+randomUUID()+'.tmp';
  try{
   const state=this.load(file),result=callback(state);
   const fd=fs.openSync(tmp,'wx');try{fs.writeFileSync(fd,JSON.stringify(state));fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   fs.renameSync(tmp,p);return result;
  }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);fs.closeSync(handle);fs.unlinkSync(lock);}
 }
 async fetch(request){
  this.calls++;
  try{
   if(request.url!=='https://d07-storage.internal/rpc'||request.method!=='POST')return new Response('',{status:404});
   const c=await request.json();let data;
   if(c.method==='read')data=this.load(c.file_id).current;
   else if(c.method==='receipt.read')data=this.load(c.file_id).receipts[c.operation_id]??null;
   else if(c.method==='write')data=this.transaction(c.file_id,state=>{
    if((state.current?.native_revision??null)!==c.expected_native_revision)throw Object.assign(Error('conflict'),{status:409});
    const value={file_id:c.file_id,native_revision:'local-native-'+randomUUID(),saved_at:new Date().toISOString(),bytes_base64:c.bytes_base64};
    state.current={...value};this.writes++;
    if(this.corruptAfterWrite){state.current.bytes_base64=Buffer.from(Buffer.from(c.bytes_base64,'base64').toString('utf8')+' ').toString('base64');this.corruptAfterWrite=false;}
    return value;
   });
   else if(c.method==='receipt.create'){
    if(this.failReceiptOnce){this.failReceiptOnce=false;return new Response('',{status:503});}
    data=this.transaction(c.file_id,state=>{
     if(state.receipts[c.operation_id] && JSON.stringify(state.receipts[c.operation_id])!==JSON.stringify(c.receipt))throw Object.assign(Error('conflict'),{status:409});
     state.receipts[c.operation_id]=c.receipt;return null;
    });
   }else return new Response('',{status:400});
   return Response.json({capabilities:this.capabilities,data});
  }catch(e){return new Response('',{status:e.status===409?409:503});}
 }
 corrupt(file,change){this.transaction(file,state=>{change(state);return null;});}
}
