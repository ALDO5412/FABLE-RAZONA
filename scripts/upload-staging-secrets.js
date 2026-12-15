import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export const names=['D06_BRIDGE_TOKEN','D07_STORAGE_TOKEN','D07_RECEIPT_KEY','D06_TRANSPORT_TOKEN','D06_SIGNING_KEY'];
export function upload(env=process.env,run=spawnSync){
 const values=names.map(name=>{const value=env[name];if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw Error('Expected a new 64-hex-character value for '+name);return value;});
 if(new Set(values).size!==names.length)throw Error('All five secrets must be different');
 const childEnv={...env};for(const name of [...names,'CLOUDFLARE_API_TOKEN','D06_REVIEWER_KEY'])delete childEnv[name];
 // Values go to gh stdin, never argv or console output.
 for(let i=0;i<names.length;i++){const r=run('gh',['secret','set',names[i],'--repo','ALDO5412/FABLE-RAZONA'],{input:values[i],encoding:'utf8',env:childEnv,stdio:['pipe','pipe','pipe']});if(r.error||r.status!==0)throw Error('GitHub secret upload failed: '+names[i]);}
 return names.length;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){try{console.log('Saved '+upload()+' repository secrets via gh stdin. Cloudflare/Python rotation is still pending.');}catch(error){console.error(error.message);process.exitCode=1;}}
