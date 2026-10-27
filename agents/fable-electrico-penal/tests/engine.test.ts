import { test } from "node:test";
import { strict as assert } from "node:assert";
import { analyzeCase, type CaseInput } from "../src/engine.js";
const base: CaseInput = { caseId:"TEST-ELEC-001", facts:[], evidence:[], hypotheses:[{id:"H1",allegedOffense:"synthetic",norm:{id:"N1",officialUrl:"https://www.bcn.cl/"},elements:[{name:"intent",status:"unknown",supportingEvidenceIds:[],opposingEvidenceIds:[]}]}]};
test("missing evidence and legal validity fails closed",()=>{ const r=analyzeCase(base); assert.equal(r.findings[0].outcome,"insufficient"); assert.ok(r.findings[0].gaps.length>=2); });
test("rejects cross-case evidence",()=>assert.throws(()=>analyzeCase({...base,evidence:[{id:"E1",caseId:"OTHER",description:"x",classification:"V"}]}),/SCOPE/));
test("rejects unknown evidence references",()=>assert.throws(()=>analyzeCase({...base,hypotheses:[{...base.hypotheses[0],elements:[{name:"intent",status:"supported",supportingEvidenceIds:["missing"],opposingEvidenceIds:[]}]}]}),/UNKNOWN_EVIDENCE/));
test("never returns guilty verdict",()=>{const r=analyzeCase(base);assert.equal(r.status,"PRELIMINARY_ONLY");assert.ok(!JSON.stringify(r).includes('"guilty"'));});
