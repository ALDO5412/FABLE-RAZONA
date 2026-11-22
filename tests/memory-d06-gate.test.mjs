import test from 'node:test';
import assert from 'node:assert/strict';
import {mediate} from '../.test-build/d06-mediation.js';

function request(token='test-token'){
 return new Request('https://synthetic.invalid/api/tests/synthetic-memory?case_id=TEST-INF-A001&state_id=TEST-STATE-001',{
  method:'GET',headers: token ? {'x-fable-verification':token} : {}
 });
}
test('D06 denies when verifier binding is absent (no bypass)',async()=>{
 const denied=await mediate(request(),{},'synthetic-verified-sub');
 assert.equal(denied?.status,403);
 assert.equal((await denied.json()).error,'D06_VERIFICATION_DENIED');
});
test('D06 denies missing user verification token without contacting verifier',async()=>{
 let called=0;
 const denied=await mediate(request(''),{D06_VERIFIER:{async fetch(){called++;return Response.json({status:'PASS'})}}},'synthetic-verified-sub');
 assert.equal(denied?.status,403);
 assert.equal(called,0);
});
test('D06 denies verifier responses that do not bind the principal',async()=>{
 const denied=await mediate(request(),{D06_VERIFIER:{async fetch(req){
  const body=await req.json();
  return Response.json({status:'PASS',...body,principal_sub:'attacker-sub'});
 }}},'synthetic-verified-sub');
 assert.equal(denied?.status,403);
});
test('D06 allows only matching trusted verifier PASS bound to request and principal',async()=>{
 const allowed=await mediate(request(),{D06_VERIFIER:{async fetch(req){
  const {token,...context}=await req.json();
  assert.equal(token,'test-token');
  assert.equal(context.principal_sub,'synthetic-verified-sub');
  return Response.json({status:'PASS',...context});
 }}},'synthetic-verified-sub');
 assert.equal(allowed,null);
});
