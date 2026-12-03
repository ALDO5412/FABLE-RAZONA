import { UNVERIFIED_SIGNATURE, derivedSignatureMetadata } from "./pdf-signature-policy.js";
import {normalizeDerivedPdfRecord} from "./pdf-derived-record-policy.js";
// Stirling-PDF adapter: synthetic fixtures only until explicit production authorization.
// Original PDF bytes are never modified; transformed output is a separate artifact.
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10000;
const headers = {"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"};
const reply = (data,status=200) => new Response(JSON.stringify(data),{status,headers});
export const DERIVED_SIGNATURE_STATUS = UNVERIFIED_SIGNATURE;
const signature = DERIVED_SIGNATURE_STATUS;
export async function runStirling(request,env,fetcher=fetch,logger=console) {
  if(request.method!=="POST") return reply({ok:false,error:"METHOD_NOT_ALLOWED"},405);
  // No real-case ingestion is authorized by this feature gate.
  if(env.ENABLE_SYNTHETIC_TESTS!=="true") return reply({ok:false,error:"NOT_ENABLED",readyForCases:false},503);
  const endpoint=(env.STIRLING_PDF_URL||"").trim();
  const token=env.STIRLING_PDF_API_KEY;
  let base;
  try {
    base=new URL(endpoint);
    if(base.protocol!=="https:" || base.username || base.password || base.search || base.hash || base.pathname!=="/" || !token)
      throw Error("INVALID_CONFIG");
  } catch {return reply({ok:false,error:"OCR_NOT_AVAILABLE",readyForCases:false},503);}
  if(request.headers.get("content-type")!=="application/pdf") return reply({ok:false,error:"PDF_REQUIRED"},415);
  if(Number(request.headers.get("content-length")||0)>MAX_BYTES) return reply({ok:false,error:"PDF_TOO_LARGE"},413);
  let bytes;
  try {bytes=new Uint8Array(await request.arrayBuffer());}
  catch {return reply({ok:false,error:"PDF_READ_FAILED"},400);}
  if(bytes.length>MAX_BYTES || bytes.length<5 || new TextDecoder().decode(bytes.slice(0,5))!=="%PDF-")
    return reply({ok:false,error:"INVALID_PDF"},400);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),TIMEOUT_MS);
  const started=Date.now();
  try {
    const form=new FormData();
    form.append("fileInput",new Blob([bytes],{type:"application/pdf"}),"synthetic.pdf");
    form.append("languages","spa");
    form.append("ocrType","skip-text");
    form.append("ocrRenderType","hocr");
    const response=await fetcher(new URL("/api/v1/misc/ocr-pdf",base),{
      method:"POST",headers:{"X-API-KEY":token},body:form,signal:controller.signal,redirect:"error"
    });
    if(!response.ok || !response.headers.get("content-type")?.toLowerCase().includes("application/pdf"))
      throw Error("OCR_UPSTREAM_FAILED");
    const output=new Uint8Array(await response.arrayBuffer());
    if(output.length>MAX_BYTES*4 || new TextDecoder().decode(output.slice(0,5))!=="%PDF-")
      throw Error("OCR_INVALID_OUTPUT");
    const hash=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data))).map(x=>x.toString(16).padStart(2,"0")).join("");
    const originalHash=await hash(bytes),derivedHash=await hash(output);
    const derivedRecord=normalizeDerivedPdfRecord({artifactType:"DERIVED_PDF",derivedSha256:derivedHash});
    const derivedSignature=derivedRecord.signature;
    logger.info(JSON.stringify({event:"stirling_ocr",status:"ok",durationMs:Date.now()-started,bytesIn:bytes.length,bytesOut:output.length}));
    return new Response(output,{status:200,headers:{"content-type":"application/pdf","cache-control":"no-store",
      "x-fable-original-sha256":originalHash,"x-fable-derived-sha256":derivedHash,
      "x-fable-signature-status":derivedSignature.status,"x-fable-signature-requires-verification":"true",
      "x-fable-artifact-type":"DERIVED_UNVERIFIED"}});
  } catch {
    logger.error(JSON.stringify({event:"stirling_ocr",status:"OCR_NOT_AVAILABLE",durationMs:Date.now()-started,metric:"fable_ocr_failures_total",increment:1}));
    return reply({ok:false,error:"OCR_NOT_AVAILABLE",signature,readyForCases:false},503);
  } finally {clearTimeout(timer);}
}
