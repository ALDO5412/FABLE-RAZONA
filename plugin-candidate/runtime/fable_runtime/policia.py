"""FABLE POLICIA: synthetic-only domain preflight; never authorizes release."""
from .core import GateError

MATTERS = frozenset({"TRANSITO","CONSUMIDOR","ORDENANZA","COPROPIEDAD","ALCOHOLES","OTRA"})
REQUIRED = ("case_id","tribunal","comuna","materia","hechos","fecha_hechos")

def preflight(request):
    if not isinstance(request, dict):
        raise GateError("JPL_INPUT","solicitud inválida")
    if any(not isinstance(request.get(k), str) or not request[k].strip() for k in REQUIRED):
        raise GateError("JPL_INPUT","antecedentes mínimos incompletos")
    if not request["case_id"].startswith("FABLE-TEST-JPL-"):
        raise GateError("JPL_ADMISSION","solo expedientes sintéticos")
    if request["materia"] not in MATTERS:
        raise GateError("JPL_MATTER","materia no reconocida")
    from datetime import date
    try:
        date.fromisoformat(request["fecha_hechos"])
    except ValueError:
        raise GateError("JPL_DATE","fecha inválida")
    return {"domain":"FABLE_POLICIA","case_id":request["case_id"],
            "status":"PREFLIGHT_ONLY","competence_verified":False,
            "ready_for_cases":False,"release_authorized":False,
            "pending":["COMPETENCE","TEMPORAL_VALIDITY","LEGAL_COVERAGE","D06","MEMORY_V2","HUMAN_REVIEW"]}
