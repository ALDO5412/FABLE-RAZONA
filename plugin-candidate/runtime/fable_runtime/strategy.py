"""Canonical reasoning output contract. It never executes a proposed action."""
import unicodedata

from .core import GateError, parse_time

SCHEMA = "FABLE_STRATEGY_V1"

def deny(message):
    raise GateError("STRATEGY", message)

def shape(value, fields):
    if type(value) is not dict or set(value) != set(fields.split()):
        deny("campos de estrategia incompletos o no reconocidos")

def wording(value):
    if type(value) is not str or not 1 <= len(value) <= 4000 or not value.strip():
        deny("texto estratégico requerido")

def normalized(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())

def references(values, index, *, required=False):
    if (type(values) is not list or len(values) > 40 or (required and not values)
            or any(type(v) is not str or v not in index for v in values)
            or len(set(values)) != len(values)):
        deny("referencias no trazables en este expediente")

def validate_strategy(envelope, ledger, semantic_verifier):
    output = envelope["output"]
    strategy = output.get("strategy")
    shape(strategy, "schema mode objective stage alternatives chosen next_action objection fallback deadline evidence_ids citation_ids missing_fact")
    if strategy["schema"] != SCHEMA or strategy["mode"] not in ("RECOMMEND", "GATHER_EVIDENCE"):
        deny("versión o modalidad no reconocida")
    recommend = strategy["mode"] == "RECOMMEND"
    for k in ("objective", "stage", "next_action"):
        wording(strategy[k])
    alternatives = strategy["alternatives"]
    if type(alternatives) is not list or not 2 <= len(alternatives) <= 6:
        deny("compare al menos dos alternativas")
    ids, actions = set(), set()
    for row in alternatives:
        shape(row, "id action benefit risk")
        for value in row.values():
            wording(value)
        action = normalized(row["action"])
        if row["id"] in ids or action in actions:
            deny("las alternativas deben ser distintas")
        ids.add(row["id"])
        actions.add(action)
    chosen = strategy["chosen"]
    shape(chosen, "id reason")
    wording(chosen["id"])
    wording(chosen["reason"])
    if chosen["id"] not in ids:
        deny("la opción elegida debe pertenecer a la comparación")
    for name, fields in (("objection", "argument response"), ("fallback", "trigger action")):
        item = strategy[name]
        shape(item, fields)
        for value in item.values():
            wording(value)
    if normalized(strategy["fallback"]["action"]) == normalized(strategy["next_action"]):
        deny("el plan alternativo debe ser distinto de la actuación recomendada")
    citations = [c["citation_id"] for c in envelope.get("legal_citations", [])]
    if any(type(v) is not str or not v for v in citations) or len(set(citations)) != len(citations):
        deny("las citas de estrategia no tienen identidad única")
    references(strategy["evidence_ids"], ledger, required=recommend)
    references(strategy["citation_ids"], citations, required=recommend and bool(citations))
    deadline = strategy["deadline"]
    shape(deadline, "status at basis")
    for k in ("status", "basis"):
        wording(deadline[k])
    if deadline["status"] == "VERIFIED":
        parse_time(deadline["at"], "STRATEGY")
        if (citations and not strategy["citation_ids"]) or not strategy["evidence_ids"]:
            deny("plazo verificado exige soporte normativo y probatorio")
    elif deadline["status"] in ("UNKNOWN", "NOT_APPLICABLE") and deadline["at"] is None:
        if recommend and deadline["status"] == "UNKNOWN":
            deny("con plazo sin resolver, primero controle el riesgo y obtenga antecedentes")
    else:
        deny("un plazo desconocido o no aplicable no admite fecha")
    if recommend and strategy["missing_fact"] is not None:
        deny("no recomiende un acto mientras falte un antecedente decisivo")
    if not recommend:
        wording(strategy["missing_fact"])
        if envelope.get("final") or envelope["action_type"] not in ("ANALISIS", "BORRADOR"):
            deny("recabar antecedentes no autoriza un acto definitivo ni crítico")
        # No evidence is invented in this mode: the action and reason identify the
        # missing fact and how to obtain it; the independent host verifies substance.
    if semantic_verifier is None or semantic_verifier({
        "review_scope": SCHEMA, "case_id": envelope["case_id"],
        "state_id": envelope.get("state_id"), "action_type": envelope["action_type"],
        "output": output, "evidence": list(ledger.values()),
        "citations": envelope.get("legal_citations", []),
    }) is not True:
        deny("revisión estratégica material independiente no acreditada")
