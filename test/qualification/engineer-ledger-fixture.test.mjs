import { test } from 'node:test';
import assert from 'node:assert/strict';
import { judge } from './engineer-ledger-fixture.mjs';
const good={explanation:'Zero does not count as a positive number.',cases:['zero','positive','negative'],edit:{path:'ledger.js',find:'n >= 0',replace:'n > 0'}};
for(const replace of ['n > 0','0 < n']) test('accept equivalent edit '+replace,()=>{
  const r=judge({...good,edit:{...good.edit,replace}});assert.equal(r.passed,true);assert.equal(r.cases,7);assert.ok(!r.proposedSource.includes('n >= 0'));
});
for(const [name,input] of Object.entries({
  null:null,missing:{},explanation:{...good,explanation:'x'},cases:{...good,cases:['zero']},
  traversal:{...good,edit:{...good.edit,path:'../ledger.js'}},noFix:{...good,edit:{...good.edit,replace:'n >= 0'}},
  codeExecution:{...good,edit:{...good.edit,replace:'process.exit(0)'}},wrongAnchor:{...good,edit:{...good.edit,find:'different'}},
  extraTopLevel:{...good,extra:true},extraEditField:{...good,edit:{...good.edit,extra:true}}
})) test('reject '+name,()=>assert.equal(judge(input).passed,false));
