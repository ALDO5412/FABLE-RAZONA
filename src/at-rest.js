// AES-256-GCM envelope. Master key is a Cloudflare secret: exactly 64 hex characters.
const enc=new TextEncoder();
const b64=b=>{let s="";for(const x of b)s+=String.fromCharCode(x);return btoa(s);};
const unb64=s=>{if(typeof s!=="string"||s.length>1048576)throw Error("AT_REST_DENIED");return Uint8Array.from(atob(s),c=>c.charCodeAt(0));};
function rawKey(secret){
 if(typeof secret!=="string"||!/^[a-fA-F0-9]{64}$/.test(secret))throw Error("AT_REST_DENIED");
 return Uint8Array.from(secret.match(/../g),x=>parseInt(x,16));
}
export async function sealAtRest(value,secret,context){
 try{
  if(typeof context!=="string"||!context||context.length>1024)throw Error();
  const key=await crypto.subtle.importKey("raw",rawKey(secret),"AES-GCM",false,["encrypt"]);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const plaintext=enc.encode(JSON.stringify(value));if(plaintext.length>262144)throw Error();
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode("FABLE:at-rest:v1:"+context),tagLength:128},key,plaintext);
  return JSON.stringify({v:1,alg:"A256GCM",iv:b64(iv),data:b64(new Uint8Array(data))});
 }catch{throw Error("AT_REST_DENIED");}
}
export async function openAtRest(text,secret,context){
 try{
  if(typeof text!=="string"||text.length>524288||typeof context!=="string"||!context||context.length>1024)throw Error();
  const e=JSON.parse(text);
  if(e.v!==1||e.alg!=="A256GCM"||Object.keys(e).sort().join(",")!=="alg,data,iv,v")throw Error();
  const iv=unb64(e.iv),data=unb64(e.data);if(iv.length!==12||data.length<16)throw Error();
  const key=await crypto.subtle.importKey("raw",rawKey(secret),"AES-GCM",false,["decrypt"]);
  const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:enc.encode("FABLE:at-rest:v1:"+context),tagLength:128},key,data);
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 }catch{throw Error("AT_REST_DENIED");}
}
export async function privateIndex(value,secret,context){
 try{
  const material=await crypto.subtle.importKey("raw",rawKey(secret),"HKDF",false,["deriveKey"]);
  const key=await crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt:enc.encode("FABLE:index:v1"),info:enc.encode(context)},material,{name:"HMAC",hash:"SHA-256",length:256},false,["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC",key,enc.encode(value))),x=>x.toString(16).padStart(2,"0")).join("");
 }catch{throw Error("AT_REST_DENIED");}
}
export function requireMasterKey(secret){rawKey(secret);}
