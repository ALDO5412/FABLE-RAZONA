import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const compiled=await build({entryPoints:['src/d07-at-rest-policy.ts'],bundle:true,write:false,format:'esm',platform:'node',target:'es2022'});
const {enforceAtRestPolicy,AtRestPolicyError}=await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].text).toString('base64'));

const denied = row => assert.throws(() => enforceAtRestPolicy(row), e =>
  e instanceof AtRestPolicyError && e.code === 'POLICY_VIOLATION' && e.status === 403);
test('at_rest absent or false preserves legacy flow', () => {
  enforceAtRestPolicy({}); enforceAtRestPolicy({at_rest:false});
});
test('active and rotating encrypted ACL metadata are accepted', () => {
  for (const status of ['active','rotating'])
    enforceAtRestPolicy({at_rest:true,algorithm:'A256GCM',key_id:'synthetic-key-1',status});
});
test('invalid at_rest metadata fails closed before token or remote calls', () => {
  const invalid=[
    null, {at_rest:null},{at_rest:'true'},{at_rest:1},
    {at_rest:true},{at_rest:true,algorithm:'AES256',key_id:'key',status:'active'},
    {at_rest:true,algorithm:'A256GCM',status:'active'},
    {at_rest:true,algorithm:'A256GCM',key_id:'bad key',status:'active'},
    {at_rest:true,algorithm:'A256GCM',key_id:'key',status:'disabled'},
    {at_rest:true,algorithm:'A256GCM',key_id:'key',status:null}
  ];
  for(const row of invalid) {
    let tokenReads=0,remoteCalls=0;
    const authorizeAndDispatch=()=>{enforceAtRestPolicy(row);tokenReads++;remoteCalls++;};
    assert.throws(authorizeAndDispatch,e=>e instanceof AtRestPolicyError && e.code==='POLICY_VIOLATION');
    assert.equal(tokenReads,0);assert.equal(remoteCalls,0);
  }
});
