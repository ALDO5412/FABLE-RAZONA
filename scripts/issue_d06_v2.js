// CLI alias for the shared d06-2 issuer; no second hashing implementation.
import {issueD06,canonical,main} from "./issue_d06.js";
import {pathToFileURL} from "node:url";
export {issueD06,canonical};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
 main().catch(()=>{console.error("D06 issuance failed; no token issued");process.exitCode=1;});
