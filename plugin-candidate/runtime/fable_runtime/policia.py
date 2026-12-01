"""FABLE POLICIA: synthetic-only domain preflight; never authorizes release."""
import re
from .core import GateError, canonical, sha256_bytes

MATTERS = frozenset({"TRANSITO","CONSUMIDOR","ORDENANZA","COPROPIEDAD","ALCOHOLES","OTRA"})
REQUIRED = ("case_id","tribunal","comuna","materia","hechos","fecha_hechos")

def preflight(request):
    if not isinstance(request, dict):
        raise GateError("JPL_INPUT","solicitud inválida")
    if any(not isinstance(request.get(k), str) or not request[k].strip() for k in REQUIRED):
        raise GateError("JPL_INPUT","antecedentes mínimos incompletos")
    if not re.fullmatch(r"TEST-JPL-[A-Z0-9_-]{1,56}", request["case_id"]):
        raise GateError("JPL_ADMISSION","solo expedientes sintéticos")
    if request["materia"] not in MATTERS:
        raise GateError("JPL_MATTER","materia no reconocida")
    from datetime import date
    try:
        date.fromisoformat(request["fecha_hechos"])
    except ValueError:
        raise GateError("JPL_DATE","fecha inválida")
    return {"request_sha256":sha256_bytes(canonical({k:request[k] for k in REQUIRED})),
            "required_procedural_review":["MATERIAL_COMPETENCE","TERRITORIAL_COMPETENCE","STANDING","LIMITATION","SERVICE","EVIDENCE","REMEDIES"],
            "domain":"FABLE_POLICIA","case_id":request["case_id"],
            "status":"PREFLIGHT_ONLY","competence_verified":False,
            "ready_for_cases":False,"release_authorized":False,
            "pending":["COMPETENCE","TEMPORAL_VALIDITY","LEGAL_COVERAGE","D06","MEMORY_V2","HUMAN_REVIEW"]}
