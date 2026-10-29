import test from "node:test";
import assert from "node:assert/strict";
import {oauthCredentialHints} from "../scripts/oauth-credential-hints.mjs";
test("only boolean credential hints are returned, never input fragments",()=>{
 const env={GOOGLE_CLIENT_ID:"synthetic-client",GOOGLE_CLIENT_SECRET:' "synthetic-private-secret" ',GOOGLE_REFRESH_TOKEN:"ya29.synthetic-private-access"};
 const result=oauthCredentialHints(env);
 assert.equal(result.GOOGLE_CLIENT_SECRET.has_whitespace,true);
 assert.equal(result.GOOGLE_CLIENT_SECRET.has_quotes,true);
 assert.equal(result.refresh_looks_like_access_token,true);
 assert.equal(result.client_id_matches_expected,false);
 function booleans(x){for(const v of Object.values(x))if(typeof v==="object")booleans(v);else assert.equal(typeof v,"boolean");}
 booleans(result);
 for(const v of Object.values(env))assert.ok(!JSON.stringify(result).includes(v));
});
test("distinguishes missing, JSON, authorization code and ID token without claiming validity",()=>{
 assert.equal(oauthCredentialHints({}).GOOGLE_REFRESH_TOKEN.present,false);
 assert.equal(oauthCredentialHints({GOOGLE_REFRESH_TOKEN:'{"token":"synthetic"}'}).GOOGLE_REFRESH_TOKEN.looks_like_json,true);
 assert.equal(oauthCredentialHints({GOOGLE_REFRESH_TOKEN:"4/synthetic"}).refresh_looks_like_authorization_code,true);
 assert.equal(oauthCredentialHints({GOOGLE_REFRESH_TOKEN:"eyJsynthetic.payload.signature"}).refresh_looks_like_id_token,true);
 assert.equal(oauthCredentialHints({GOOGLE_REFRESH_TOKEN:"1//synthetic"}).refresh_looks_like_access_token,false);
});
