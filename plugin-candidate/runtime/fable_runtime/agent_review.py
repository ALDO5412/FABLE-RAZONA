"""Synthetic preliminary ANALYST/CRITIC/EVALUATOR adapter; never grants D06 or Human Gate approval."""
import re
from .core import FableGuard, GateError, canonical, sha256_bytes

def review_synthetic(case_id, evidence, output, guard):
    if not isinstance(case_id,str) or not re.fullmatch(r"TEST-CASE-[A-Z0-9_-]{4,50}",case_id):
        raise GateError("AGENT_SCOPE","synthetic case required")
    if type(guard) is not FableGuard:
        raise GateError("AGENT_GUARD","canonical guard required")
    if not isinstance(evidence,list) or len(evidence)>100 or any(not isinstance(x,dict) for x in evidence):
        raise GateError("AGENT_INPUT","invalid evidence")
    if not isinstance(output,dict) or set(output)!={"claims"} or not isinstance(output["claims"],list) or not 1<=len(output["claims"])<=100:
        raise GateError("AGENT_INPUT","invalid claims")
    for claim in output["claims"]:
        if not isinstance(claim,dict) or not isinstance(claim.get("evidence_ids"),list) or any(not isinstance(x,str) for x in claim["evidence_ids"]):
            raise GateError("AGENT_INPUT","invalid claim")
    try:
        ledger=guard.validate_evidence(case_id,evidence)
        guard.validate_claims(output,ledger)
        score=guard.confidence_score(output,ledger)
    except GateError:
        raise
    except (TypeError,ValueError,KeyError,AttributeError) as exc:
        raise GateError("AGENT_INPUT","malformed review input") from exc
    return {"case_id":case_id,"input_sha256":sha256_bytes(canonical({"case_id":case_id,"evidence":evidence,"output":output})),
            "confidence_indicator":score,"status":"VALIDATION_PENDING","provenance":"SYNTHETIC_FIXTURE_ONLY",
            "claim_count":len(output["claims"]),"evidence_count":len(ledger),
            "requires_d06":True,"requires_human_gate":True,"execution_authorized":False,"ready_for_cases":False}
