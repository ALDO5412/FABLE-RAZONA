// Boolean-only hints: never return values, lengths, prefixes, hashes or provider bodies.
const names=["GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","GOOGLE_REFRESH_TOKEN"];
const expectedClient="1073326603990-itrng4guopqokt3o21vuhpdqci6f01sv.apps.googleusercontent.com";
export function oauthCredentialHints(env={}){
 const result={};
 for(const name of names){
  const value=typeof env[name]==="string"?env[name]:"";
  result[name]={present:value.length>0,has_whitespace:/\s/.test(value),
   has_quotes:/["']/.test(value),looks_like_json:/^\s*[\[{]/.test(value)};
 }
 const id=typeof env.GOOGLE_CLIENT_ID==="string"?env.GOOGLE_CLIENT_ID:"";
 const token=typeof env.GOOGLE_REFRESH_TOKEN==="string"?env.GOOGLE_REFRESH_TOKEN:"";
 result.client_id_matches_expected=id===expectedClient;
 // These are hints only. Google token formats can change.
 result.refresh_looks_like_access_token=token.startsWith("ya29.");
 result.refresh_looks_like_authorization_code=token.startsWith("4/");
 result.refresh_looks_like_id_token=/^eyJ[^.]*\.[^.]+\.[^.]+$/.test(token);
 return result;
}
