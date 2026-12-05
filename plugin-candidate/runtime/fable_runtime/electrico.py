"""FABLE Eléctrico: structured Chilean retail-distribution review on the canonical guard."""
from dataclasses import dataclass
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo
from types import MappingProxyType
from urllib.parse import parse_qs, urlsplit
import re

from .core import CASE_RE, GateError, canonical, parse_time, sha256_bytes, verify_hmac

MODULE = "FABLE_ELECTRICO"
SCHEMA = "FABLE_ELECTRICO_REVIEW_V1"
ARCHITECTURE = "MEMORY_V2_PR39"
FABLE_ELECTRICO_READY_FOR_CASES = False
HOSTS = frozenset({"www.sec.cl", "sec.cl"})
SOURCES = MappingProxyType({
    "LGSE": "https://www.bcn.cl/leychile/navegar?idNorma=258171",
    "DS327": "https://www.bcn.cl/leychile/navegar?idNorma=124102",
    "SEC_RECLAMO": "https://www.sec.cl/reclamar-en-sec/",
    "SEC_CORTE": "https://www.sec.cl/reclamo-por-corte-de-luz/",
    "SEC_COMPENSA": "https://www.sec.cl/informe-sec-compensaciones/",
    "SEC_DANOS": "https://www.sec.cl/area-ciudadana/dano-de-artefactos-a-causa-de-cambios-en-el-suministro/",
})
CONTROLS = frozenset({"vigencia", "competencia", "legitimacion", "plazo", "trazabilidad"})
SAFETY = ("Si hay cables caídos, chispas o peligro inmediato, mantén distancia, no manipules "
          "la instalación y avisa de inmediato a emergencias y a la distribuidora. "
          "No esperes el trámite de reclamo.")

@dataclass(frozen=True)
class Route:
    title: str
    scope: str
    facts: tuple[str, ...]
    sources: tuple[str, ...]
    steps: tuple[str, ...]

def spec(title, scope, facts, sources, *steps):
    return Route(title, scope, tuple(facts.split()), tuple(sources.split()), steps)

ROUTES = MappingProxyType({
    "CORTE": spec("Corte de suministro", "Suministro interrumpido, distinto de corte comercial",
        "inicio reposicion folio distribuidora", "LGSE SEC_CORTE",
        "Reportar el corte por el canal de interrupciones, sin esperar el trámite de facturación.",
        "Registrar inicio, reposición y folio; distinguir hechos observados de causa informada."),
    "CALIDAD": spec("Variaciones de tensión", "Eventos de calidad sin diagnosticar instalaciones",
        "fecha_evento sintomas folio informe_red", "DS327 SEC_DANOS",
        "Solicitar antecedentes del evento en la red.",
        "Separar observaciones, informe técnico y causalidad; no recomendar manipular el medidor."),
    "BOLETA": spec("Boleta y cobros", "Conciliación aritmética de partidas respaldadas",
        "periodo tarifa_informada cargos_clp abonos_clp total_clp", "LGSE SEC_RECLAMO",
        "Solicitar desglose, período, opción tarifaria y origen de cada ajuste.",
        "Cotejar partidas sin equiparar discrepancia aritmética con cobro ilegal."),
    "MEDIDOR": spec("Lecturas y medidor", "Diferencia de lecturas sin cambio de equipo",
        "periodo lectura_anterior_wh lectura_actual_wh tipo_lectura continuidad_equipo", "DS327 SEC_RECLAMO",
        "Cotejar lecturas y si fueron registradas o estimadas.",
        "Solicitar actas si hubo cambio, reinicio o corrección; no extrapolar lecturas."),
    "CORTE_PAGO": spec("Suspensión o reposición por deuda", "Hechos comerciales verificables",
        "boleta aviso fecha_pago folio corte reposicion", "DS327 SEC_RECLAMO",
        "Cotejar vencimiento, recepción del pago, aviso y tiempos de corte y reposición.",
        "Revisar los cobros de corte y reposición por separado."),
    "COMPENSACION": spec("Compensación por interrupción", "Verificar mecanismo, acto y aplicación",
        "evento acto_aplicable periodo fecha_abono cuenta", "LGSE SEC_COMPENSA",
        "Identificar el origen de la interrupción y el mecanismo aplicable.",
        "Distinguir abono regulatorio, acuerdo e indemnización; no estimar un monto sin sustento."),
    "DANOS": spec("Daño de artefactos", "Prueba de daño y nexo con evento de red",
        "fecha_evento artefacto diagnostico valor respuesta", "DS327 SEC_DANOS",
        "Conservar diagnóstico y antecedentes del evento; pedir revisión a la distribuidora.",
        "No afirmar causalidad, responsabilidad ni derecho a un monto antes del cotejo."),
    "ESCALAMIENTO": spec("Reclamo ante SEC", "Reclamo comercial ordinario, no canal de emergencia",
        "pretension ingreso_distribuidora folio estado_respuesta recepcion_respuesta", "DS327 SEC_RECLAMO",
        "Comprobar comprobante y fecha de ingreso o respuesta.",
        "Si falta constancia del ingreso, formalizar y conservar el folio; si consta falta de respuesta en plazo o disconformidad, revisar el escalamiento ante SEC."),
})

def deny(gate, detail):
    raise GateError("ELECTRICO_" + gate, detail)

def text(value, limit=240):
    return type(value) is str and 0 < len(value.strip()) <= len(value) <= limit

def checklist(route_id):
    if type(route_id) is not str or route_id not in ROUTES:
        deny("MODULO", "ruta no reconocida")
    row = ROUTES[route_id]
    return {"module": MODULE, "architecture": ARCHITECTURE, "id": route_id,
            "title": row.title, "scope": row.scope, "facts": row.facts,
            "controls": sorted(CONTROLS), "source_catalog": [SOURCES[x] for x in row.sources],
            "steps": row.steps, "safety": SAFETY, "ready_for_cases": False}

def _integer(value):
    # Whole CLP or Wh. Strict ASCII canonical representation, no coercion or rounding.
    if type(value) is not str or not re.fullmatch(r"0|[1-9][0-9]{0,11}", value):
        deny("CALCULO", "monto CLP o lectura Wh no canónico")
    return int(value)

def _day(value):
    if value == "ND":
        return None
    if type(value) is not str or not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
        deny("PLAZO", "fecha no canónica")
    try:
        return date.fromisoformat(value)
    except ValueError:
        deny("PLAZO", "fecha inexistente")

def arithmetic(route_id, facts, cutoff=None):
    if route_id == "BOLETA":
        charges, credits, observed = (_integer(facts[x]) for x in ("cargos_clp", "abonos_clp", "total_clp"))
        subtotal = charges - credits
        return {"unidad": "CLP", "subtotal_segun_partidas": subtotal,
                "diferencia_total_menos_subtotal": observed - subtotal}
    if route_id == "MEDIDOR":
        if facts["tipo_lectura"] not in {"REAL", "ESTIMADA", "MIXTA", "NO_VERIFICADA"}:
            deny("CALCULO", "clasificación de lectura no reconocida")
        if facts["continuidad_equipo"] not in {"CONFIRMADA", "NO_CONFIRMADA"}:
            deny("CALCULO", "continuidad del equipo no reconocida")
        a, b = (_integer(facts[x]) for x in ("lectura_anterior_wh", "lectura_actual_wh"))
        if facts["continuidad_equipo"] != "CONFIRMADA" or facts["tipo_lectura"] != "REAL" or b < a:
            return {"unidad": "Wh", "diferencia_lecturas_reales": None, "estado": "REQUIERE_COTEJO"}
        return {"unidad": "Wh", "diferencia_lecturas_reales": b-a, "estado": "ARITMETICA"}
    if route_id == "ESCALAMIENTO":
        entered = _day(facts["ingreso_distribuidora"])
        received = _day(facts["recepcion_respuesta"])
        response = facts["estado_respuesta"]
        if response not in {"ND", "RECIBIDA", "SIN_RESPUESTA_ACREDITADA"} or (received is not None) != (response == "RECIBIDA"):
            deny("PLAZO", "recepción y estado de respuesta discordantes")
        if (cutoff is None or any(d is not None and d > cutoff for d in (entered, received))
                or (entered and received and received < entered)):
            deny("PLAZO", "cronología incompatible con la fecha de corte")
        end = received if response == "RECIBIDA" else cutoff if response == "SIN_RESPUESTA_ACREDITADA" else None
        return {"unidad": "dias_calendario_observados", "desde": entered.isoformat() if entered else None,
                "hasta": end.isoformat() if end else None,
                "diferencia": (end-entered).days if end and entered else None,
                "vencimiento_legal_determinado": False}
    return None

def _family(value):
    url = urlsplit(value)
    if url.scheme != "https" or url.username is not None or url.password is not None or url.port not in (None, 443) or url.fragment:
        return None
    if url.hostname in HOSTS and not url.query:
        return next((k for k, v in SOURCES.items() if k.startswith("SEC_") and url.path == urlsplit(v).path), None)
    if url.hostname in {"bcn.cl", "www.bcn.cl"} and url.path.lower() == "/leychile/navegar":
        q = parse_qs(url.query, keep_blank_values=True, strict_parsing=True, max_num_fields=4)
        values = q.get("idNorma", []) + q.get("i", [])
        if len(values) == 1 and set(q) <= {"idNorma", "i", "idVersion", "idParte"} and all(len(v) == 1 for v in q.values()):
            return {"258171": "LGSE", "124102": "DS327"}.get(values[0])
    return None

def receipt_payload(e, receipt):
    return {"scope": SCHEMA, "module": MODULE, "architecture": ARCHITECTURE,
            **{k:e[k] for k in ("case_id","state_id","release_id","action_type","author_id","product_hash","output_sha256")},
            "evidence_sha256": sha256_bytes(canonical(e["evidence"])),
            "citations_sha256": sha256_bytes(canonical(e["legal_citations"])),
            "reviewer_id": receipt.get("reviewer_id"), "decision": receipt.get("decision")}

def validate_electrico(e, key, trusted_review, ledger):
    try:
        if (e.get("module") != MODULE or e.get("final", False) is not False
                or e.get("action_type") not in {"BORRADOR", "ANALISIS"}):
            deny("ESTADO", "sólo análisis o borrador de prueba")
        case = e["case_id"]
        if not case.startswith("TEST-") or not CASE_RE.fullmatch(case):
            deny("AISLAMIENTO", "expediente real bloqueado")
        if any(not text(e.get(k), 160) for k in ("state_id", "release_id", "author_id")):
            deny("TRAZA", "autor, estado y versión requeridos")
        out = e["output"]
        if set(out) != {"claims", "strategy", "electrico_review"}:
            deny("ESQUEMA", "salida eléctrica inesperada o mezclada")
        review = out["electrico_review"]
        if type(review) is not dict or set(review) != {"route", "as_of", "facts", "citation_ids", "controls", "arithmetic"}:
            deny("ESQUEMA", "revisión eléctrica incompleta")
        route_id = review["route"]
        if type(route_id) is not str or route_id not in ROUTES:
            deny("MODULO", "ruta desconocida")
        route = ROUTES[route_id]
        cutoff = parse_time(review["as_of"], "ELECTRICO_VIGENCIA")
        now = datetime.now(timezone.utc)
        if cutoff > now:
            deny("VIGENCIA", "fecha de corte futura")
        refs = review["citation_ids"]
        if type(refs) is not list or not 0 < len(refs) <= 32 or not all(text(x,120) for x in refs) or len(set(refs)) != len(refs):
            deny("FUENTE", "identificadores de citas inválidos")
        by_id = {c["citation_id"]:c for c in e["legal_citations"]}
        if len(by_id) != len(e["legal_citations"]) or set(refs) != set(by_id):
            deny("FUENTE", "citas duplicadas o no vinculadas")
        families = set()
        for ref in refs:
            c = by_id[ref]
            family = _family(c["url"])
            if not family or not text(c.get("official_locator")):
                deny("FUENTE", "fuente oficial o localizador insuficiente")
            if parse_time(c["applicable_at"], "ELECTRICO_VIGENCIA") != cutoff:
                deny("VIGENCIA", "fecha jurídica discordante")
            families.add(family)
        if not set(route.sources) <= families:
            deny("FUENTE", "faltan fuentes requeridas por la ruta")
        facts = review["facts"]
        if type(facts) is not dict or set(facts) != set(route.facts):
            deny("HECHO", "hechos incompletos o fuera de módulo")
        for fact in facts.values():
            if type(fact) is not dict or set(fact) != {"value", "evidence_id"} or not text(fact["value"], 2048) or not text(fact["evidence_id"], 120):
                deny("HECHO", "dato o vínculo de evidencia inválido")
            source = ledger.get(fact["evidence_id"])
            if source is None or source["case_id"] != case or parse_time(source["retrieved_at"], "ELECTRICO_EVIDENCIA") > now:
                deny("EVIDENCIA", "hecho sin evidencia del expediente")
        checks = review["controls"]
        if type(checks) is not dict or set(checks) != CONTROLS:
            deny("CONTROL", "matriz de controles incompleta")
        for name, c in checks.items():
            if (type(c) is not dict or set(c) != {"status", "reason", "citation_id"}
                    or c["status"] not in {"PASS", "NOT_APPLICABLE"} or c["citation_id"] not in refs
                    or not text(c["reason"], 2048) or (name in {"vigencia","trazabilidad"} and c["status"] != "PASS")):
                deny("CONTROL", "control no motivado, abierto o incompatible")
        local_day = cutoff.astimezone(ZoneInfo("America/Santiago")).date()
        if canonical(review["arithmetic"]) != canonical(arithmetic(route_id, {k:v["value"] for k,v in facts.items()}, local_day)):
            deny("CALCULO", "aritmética no reproducible")
        receipt = e["electrico_receipt"]
        if type(receipt) is not dict or set(receipt) != {"reviewer_id", "decision", "signature"}:
            deny("D06", "recibo inválido")
        if (not key or not text(receipt["reviewer_id"], 160) or receipt["reviewer_id"] == e["author_id"]
                or receipt["decision"] != "REVIEWED_TEST_CANDIDATE" or not text(receipt["signature"], 128)):
            deny("D06", "revisión no independiente")
        payload = receipt_payload(e, receipt)
        if not verify_hmac(payload, receipt["signature"], key):
            deny("D06", "firma no vinculada")
        if trusted_review is None or trusted_review({"review_scope": SCHEMA, "case_id": case,
                "state_id": e["state_id"], "receipt_context": payload, "module_scope": route.scope,
                "review": review, "evidence": e["evidence"], "citations": e["legal_citations"]}) is not True:
            deny("D06", "sin revisión material independiente del host")
    except GateError:
        raise
    except (KeyError, TypeError, ValueError, OverflowError) as exc:
        raise GateError("ELECTRICO_ESQUEMA", "revisión eléctrica inválida") from exc

if __name__ == "__main__":
    import argparse
    import json
    parser = argparse.ArgumentParser(description="Catálogo local: sin datos reales, sin almacenamiento ni envío.")
    parser.add_argument("route", choices=sorted(ROUTES))
    args = parser.parse_args()
    print(json.dumps(checklist(args.route), ensure_ascii=False, indent=2))
