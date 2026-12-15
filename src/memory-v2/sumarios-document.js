// Read-only verification of explicitly provisioned synthetic binary Drive files.
// No caller-supplied hash or file ID is authoritative. No native Docs export equivalence.
export const MAX_FS_DOCUMENT_BYTES=1048576;
export async function observeSyntheticDriveFile(getFile,expected){
 if(!expected||!/^TEST-FS-[A-Z0-9_-]{4,52}$/.test(expected.case_id)||!/^TEST-EVID-[A-Z0-9-]{4,40}$/.test(expected.evidence_id)||! /^[A-Za-z0-9_-]{10,160}$/.test(expected.file_id)||! /^[a-f0-9]{64}$/.test(expected.expected_sha256))throw Error("INVALID_DOCUMENT_REFERENCE");
 const check=async()=>{
  const m=await (await getFile(expected.file_id,"metadata")).json();
  if(m.id!==expected.file_id||m.trashed!==false||m.mimeType!=="application/json"||m.appProperties?.project!=="FABLE-RAZONA"||m.appProperties?.namespace!=="TEST"||m.appProperties?.case_id!==expected.case_id||m.appProperties?.evidence_id!==expected.evidence_id||typeof m.version!=="string"||!/^\d+$/.test(m.version)||typeof m.size!=="string"||!/^\d+$/.test(m.size)||Number(m.size)>MAX_FS_DOCUMENT_BYTES)throw Error("DRIVE_METADATA_MISMATCH");
  return m;
 };
 const before=await check();
 const response=await getFile(expected.file_id,"media");
 if(!response.ok||!response.body)throw Error("DRIVE_READ_FAILED");
 const reader=response.body.getReader(),chunks=[];let size=0;
 try{for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>MAX_FS_DOCUMENT_BYTES){await reader.cancel();throw Error("DRIVE_SIZE_LIMIT");}chunks.push(part.value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}
 const after=await check();
 if(before.version!==after.version||before.size!==after.size||size!==Number(before.size))throw Error("DRIVE_REVISION_CHANGED");
 const observed=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 if(observed!==expected.expected_sha256)throw Error("DRIVE_HASH_MISMATCH");
 const fixture=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
 if(!fixture||Object.keys(fixture).sort().join(",")!=="case_id,evidence_id,schema,synthetic"||fixture.schema!=="FABLE_FS_DOCUMENT_FIXTURE_V1"||fixture.synthetic!==true||fixture.case_id!==expected.case_id||fixture.evidence_id!==expected.evidence_id)throw Error("DRIVE_FIXTURE_INVALID");
 return {schema:"FABLE_FS_DOCUMENT_OBSERVATION_V1",case_id:expected.case_id,evidence_id:expected.evidence_id,file_id:expected.file_id,drive_version:before.version,byte_length:size,observed_sha256:observed,observed_at:new Date().toISOString(),integrity_match:true,document_authenticity_verified:false,ready_for_cases:false};
}
