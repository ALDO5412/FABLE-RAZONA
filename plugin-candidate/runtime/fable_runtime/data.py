"""Candidate DATA adapter; no release or external transfer authority."""
from decimal import (Context, Decimal, DivisionByZero, Inexact, InvalidOperation,
                     Overflow, ROUND_HALF_EVEN, localcontext)
from .core import GateError, canonical, sha256_bytes, require_sha, CASE_RE

CAPABILITIES = dict(zip(
    ("DATA-%02d" % i for i in range(1,17)),
    ("business_analysis","metric_diagnostics","kpi_reporting","kpi_design",
     "market_sizing","data_quality","validation","report","dashboard",
     "visualization","notebook","export","publication","refresh","context","onboarding")))
LOCAL = {"sum","difference","ratio","quality"}

_PRECISION = 256
_CALC_CONTEXT = Context(prec=_PRECISION, rounding=ROUND_HALF_EVEN, Emin=-999999,
                        Emax=999999, capitals=1, clamp=0, flags=[],
                        traps=[InvalidOperation, DivisionByZero, Overflow])

def calculate(operation, values):
    if operation not in LOCAL or not isinstance(values,list) or not values or len(values)>100000:
        raise GateError("DATA_INPUT","unsupported operation or input")
    if operation == "quality":
        return {"rows":len(values),"missing":sum(v is None for v in values),
                "duplicate_values":len(values)-len({canonical(v) for v in values})}
    try:
        if any(not isinstance(v,str) or len(v)>100 for v in values):
            raise ValueError()
        with localcontext(_CALC_CONTEXT) as ctx:
            nums=[Decimal(v) for v in values]
            if any(not n.is_finite() or abs(n.adjusted())>100 for n in nums):
                raise ValueError()
            if operation!="sum" and len(nums)!=2:
                raise ValueError()
            if operation=="ratio":
                result=nums[0]/nums[1]
            else:
                # Accepted coefficients, scale range and row cap fit exact intermediates.
                # Reject an unrepresentable final sum rather than silently losing money.
                ctx.prec=512
                ctx.traps[Inexact]=True
                result=sum(nums,Decimal(0)) if operation=="sum" else nums[0]-nums[1]
                ctx.prec=_PRECISION
                result=ctx.create_decimal(result)
            return {"value":str(result),"precision":_PRECISION}
    except (ArithmeticError,ValueError,InvalidOperation) as exc:
        raise GateError("DATA_CALCULATION","invalid numeric input") from exc

class DataAdapter:
    """Host supplies trusted evidence and capability dispatch; absent host denies."""
    def __init__(self, evidence_loader, authorize, dispatch=None):
        self._load=evidence_loader
        self._authorize=authorize
        self._dispatch=dispatch

    def execute(self, case_id, capability, evidence_id, operation, unit):
        if not isinstance(case_id,str) or not CASE_RE.fullmatch(case_id):
            raise GateError("CASE_ID","invalid case")
        if capability not in CAPABILITIES or not isinstance(unit,str) or not unit.strip():
            raise GateError("DATA_INPUT","invalid capability or unit")
        if self._authorize(case_id,capability,evidence_id) is not True:
            raise GateError("DATA_ACCESS","not authorized")
        source=self._load(case_id,evidence_id)
        if not isinstance(source,dict) or source.get("case_id")!=case_id or source.get("evidence_id")!=evidence_id:
            raise GateError("CASE_ISOLATION","source mismatch")
        require_sha(source.get("sha256"),"DATA_SOURCE")
        values=source.get("values")
        if sha256_bytes(canonical(values))!=source["sha256"] or not source.get("version") or not source.get("locator"):
            raise GateError("DATA_SOURCE","source integrity or provenance missing")
        if capability in {"DATA-01","DATA-02","DATA-03","DATA-05","DATA-06","DATA-07"} and operation in LOCAL:
            result=calculate(operation,values)
        else:
            if self._dispatch is None:
                raise GateError("DATA_UNAVAILABLE","host capability unavailable")
            result=self._dispatch(case_id, CAPABILITIES[capability], operation, source)
        output={"case_id":case_id,"capability":capability,"operation":operation,
                "unit":unit,"evidence_id":evidence_id,"source_sha256":source["sha256"],
                "source_version":source["version"],"locator":source["locator"],
                "result":result,"status":"CANDIDATE_UNVERIFIED"}
        return {**output,"output_sha256":sha256_bytes(canonical(output))}

