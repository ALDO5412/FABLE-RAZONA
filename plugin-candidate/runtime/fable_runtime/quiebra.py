"""Stateless Chilean insolvency review over the canonical Fable guard."""
from dataclasses import dataclass
from datetime import date, datetime, timezone
from types import MappingProxyType
from urllib.parse import parse_qs, urlsplit

from .core import CASE_RE, GateError, canonical, parse_time, sha256_bytes, verify_hmac

MODULE = "FABLE_QUIEBRA"
FABLE_QUIEBRA_READY_FOR_CASES = False
ARCHITECTURE = "MEMORY_V2_PR39"
SCHEMA = "FABLE_QUIEBRA_REVIEW_V1"
CONTROLS = frozenset(("vigencia", "competencia", "legitimacion", "admisibilidad", "prescripcion"))
STATUSES = {"PASS", "NOT_APPLICABLE"}  # Exceptions still need host review and reasons.
JUDICIAL_HOSTS = {"pjud.cl", "www.pjud.cl", "juris.pjud.cl"}
OFFICIAL_SOURCES = MappingProxyType({
    "CONCURSAL": "https://www.bcn.cl/leychile/navegar?idNorma=1058072",
    "REFORMA_21563": "https://www.bcn.cl/leychile/navegar?idLey=21563",
    "CIVIL": "https://www.bcn.cl/leychile/navegar?idNorma=172986",
    "COMERCIO": "https://www.bcn.cl/leychile/navegar?idNorma=1974",
    "PROCESAL": "https://www.bcn.cl/leychile/navegar?idNorma=22740",
    "LABORAL": "https://www.bcn.cl/leychile/navegar?idNorma=207436",
    "TRIBUTARIO": "https://www.bcn.cl/leychile/navegar?idNorma=6374",
    "PENAL": "https://www.bcn.cl/leychile/navegar?idNorma=1984",
    "SUPERIR": "https://www.superir.gob.cl/biblioteca-digital/normas/",
    "PODER_JUDICIAL": "https://www.pjud.cl/portal-unificado-sentencias",
})

@dataclass(frozen=True)
class Module:
    name: str
    facts: tuple[str, ...]
    sources: tuple[str, ...]
    scope: str

def spec(name, facts, sources, scope):
    return Module(name, tuple(facts.split()), tuple(sources.split()), scope)

MODULES = MappingProxyType(dict(
    REGIMEN=spec("Régimen y transición", "tipo_deudor actividad fecha_inicio", "CONCURSAL", "Clasificar deudor y versionar el régimen según la fecha de inicio."),
    COMPETENCIA=spec("Competencia", "domicilio tribunal procedimiento expedientes_concurrentes", "CONCURSAL PROCESAL", "Cotejar domicilio, competencia material y procedimientos previos."),
    LEGITIMACION=spec("Legitimación y personería", "parte calidad mandato titulo", "CONCURSAL CIVIL", "Distinguir titularidad, representación y vigencia del poder."),
    ADMISIBILIDAD=spec("Admisibilidad y notificaciones", "solicitud anexos resolucion publicacion", "CONCURSAL PROCESAL", "Contrastar requisitos, oportunidad y constancias de notificación."),
    PLAZOS=spec("Plazos, prescripción y caducidad", "hecho_inicial regla_computo hitos suspensiones", "CONCURSAL CIVIL", "No intercambiar prescripción, caducidad o días hábiles sin una regla revisada."),
    RENEGOCIACION=spec("Renegociación de persona deudora", "obligaciones mora notificaciones acuerdo", "CONCURSAL", "Distinguir trámite administrativo, elegibilidad, acuerdo y sus efectos."),
    REORG_ORDINARIA=spec("Reorganización ordinaria", "empresa pasivo propuesta financiamiento", "CONCURSAL COMERCIO", "Revisar protección financiera, información de acreedores y propuesta."),
    REORG_SIMPLIFICADA=spec("Reorganización simplificada", "tamano_empresa pasivo propuesta veedor", "CONCURSAL", "Comprobar tamaño de empresa, antecedentes exigibles y etapas simplificadas."),
    LIQ_VOLUNTARIA=spec("Liquidación voluntaria", "deudor inventario acreedores juicios", "CONCURSAL", "Cotejar solicitud, integridad de inventario, gravámenes y juicios."),
    LIQ_FORZOSA=spec("Liquidación forzosa", "causal titulo notificacion oposicion", "CONCURSAL PROCESAL", "Separar causal invocada, título, oposición y actuaciones judiciales."),
    LIQ_SIMPLIFICADA=spec("Liquidación simplificada", "tipo_deudor tamano_empresa inventario acreedores", "CONCURSAL", "Verificar el régimen aplicable y distinguir vía voluntaria de forzosa."),
    CREDITOS=spec("Créditos, preferencias y reparto", "titulo cuantia garantia objecion", "CONCURSAL CIVIL", "Clasificar con respaldo, sin inferir prelación solo del acreedor o monto."),
    PATRIMONIO=spec("Patrimonio, contratos y garantías", "activo dominio gravamen contrato", "CONCURSAL CIVIL COMERCIO", "Separar titularidad, realización, garantías y efectos contractuales."),
    FINANZAS=spec("Flujos y escenario de recuperación", "periodo activo_realizable pasivo costos", "CONCURSAL", "Calcular flujos CLP sin confundir estimación, prelación y saldo exigible."),
    REVOCATORIA=spec("Acciones revocatorias y efectos civiles", "acto fecha_acto contraparte contraprestacion", "CONCURSAL CIVIL", "Identificar acto, vinculación y hechos relevantes sin imputar fraude."),
    LABORAL=spec("Relaciones laborales y créditos", "vinculo remuneraciones termino cotizaciones", "CONCURSAL LABORAL", "Conciliar antecedentes laborales, previsionales y posibles preferencias."),
    TRIBUTARIO=spec("Obligaciones y créditos tributarios", "impuesto periodo acto_fiscal saldo", "CONCURSAL TRIBUTARIO", "Separar determinación, exigibilidad, impugnación y privilegio."),
    SUCESIONES=spec("Sucesiones, cesiones y patrimonio concursal", "fecha_fallecimiento calidad_invocada titulo_sucesorio inventario cesiones individualizacion_cuota", "CIVIL CONCURSAL", "Separar titularidad y cuota hereditaria de bienes singulares; contrastar pasivo hereditario y efectos concursales sin presumir dominio ni oponibilidad."),
    EXTINCION=spec("Extinción de obligaciones y saldos insolutos", "resolucion_termino fecha_termino firmeza obligaciones excepciones garantes", "CIVIL CONCURSAL", "Distinguir modo civil de extinción, término concursal, excepciones, mala fe y alcance respecto de garantes; no presume extinción universal."),
    TRANSFRONTERIZA=spec("Insolvencia transfronteriza", "estado_origen resolucion_extranjera representacion_extranjera centro_intereses bienes_en_chile pretension_reconocimiento", "CONCURSAL PROCESAL", "Separar acceso, reconocimiento, carácter principal o no principal, medidas y alcance territorial; no presume eficacia automática."),
    PENAL_CONCURSAL=spec("Riesgos penales concursales", "hecho fecha_hecho intervinientes evidencia_cargo evidencia_descargo", "CONCURSAL PENAL", "Contrastar elementos, indicios y descargos sin atribuir responsabilidad."),
))

def _deny(gate, message):
    raise GateError("QUIEBRA_" + gate, message)

def _bounded_text(value, limit=4096):
    return type(value) is str and 0 < len(value.strip()) <= limit and len(value) <= limit

def _names(values, limit=64):
    return (type(values) is list and 0 < len(values) <= limit
            and all(_bounded_text(x, 120) for x in values)
            and len(set(values)) == len(values))

def _same_time(value, other):
    return parse_time(value, "QUIEBRA_VIGENCIA") == parse_time(other, "QUIEBRA_VIGENCIA")

def _norm_source(url):
    """Identify primary statute families; this is not a retrieval receipt."""
    uri = urlsplit(url)
    if uri.scheme != "https" or uri.username or uri.password or uri.fragment or uri.port not in (None, 443):
        _deny("FUENTE", "origen incompatible")
    q = parse_qs(uri.query)
    if uri.hostname in {"bcn.cl", "www.bcn.cl"} and uri.path.lower() == "/leychile/navegar":
        ids = {"1058072":"CONCURSAL", "172986":"CIVIL", "1974":"COMERCIO",
               "22740":"PROCESAL", "207436":"LABORAL", "6374":"TRIBUTARIO",
               "1984":"PENAL"}
        observed = q.get("idNorma", []) + q.get("i", [])
        legal = q.get("idLey", [])
        if observed and legal:
            _deny("FUENTE", "identificadores normativos ambiguos")
        if observed and len(observed) == 1:
            return ids.get(observed[0])
        if legal == ["20720"]:
            return "CONCURSAL"
        if legal == ["21563"]:
            return "REFORMA_21563"
    if uri.hostname in JUDICIAL_HOSTS:
        return "PODER_JUDICIAL"
    if uri.hostname in {"www.superir.gob.cl", "superir.gob.cl"}:
        return "SUPERIR"
    return None


# Normalize only factual classifications; no calendar rule or legal threshold is inferred.
OPTIONS = MappingProxyType({
    "tipo_deudor": frozenset(("PERSONA", "EMPRESA", "EN_DISCUSION")),
    "tamano_empresa": frozenset(("MICRO", "PEQUENA", "MEDIANA", "GRANDE", "NO_APLICA", "EN_DISCUSION")),
})
DATE_FIELDS = frozenset(("fecha_inicio", "hecho_inicial", "fecha_acto", "fecha_hecho", "fecha_fallecimiento", "fecha_termino"))

def module_checklist(module_id):
    """Structured intake for the existing Fable client; not a second reasoning engine."""
    if type(module_id) is not str or module_id not in MODULES:
        _deny("MODULO", "módulo no reconocido")
    row = MODULES[module_id]
    return {"module":MODULE, "id":module_id, "title":row.name, "scope":row.scope,
            "required_facts":row.facts, "required_controls":tuple(sorted(CONTROLS)),
            "official_discovery_sources":tuple(OFFICIAL_SOURCES[x] for x in row.sources),
            "ready_for_cases":FABLE_QUIEBRA_READY_FOR_CASES}

def _validate_fact_value(name, value, applicable):
    if name in OPTIONS and value not in OPTIONS[name]:
        _deny("HECHO", "tipo de hecho no reconocido")
    if name in DATE_FIELDS:
        try:
            stamp = date.fromisoformat(value)
            if stamp.isoformat() != value or stamp > parse_time(applicable).date():
                raise ValueError("cutoff")
        except ValueError as exc:
            raise GateError("QUIEBRA_FECHA_HECHO", "fecha factual inválida o posterior al corte") from exc

def _trace_sources(citations, rule, refs, applicable):
    if type(citations) is not list or not 0 < len(citations) <= 64 or not _names(refs):
        _deny("FUENTE", "se requieren citas vinculadas")
    by_id = {}
    for citation in citations:
        key = citation.get("citation_id")
        if not _bounded_text(key, 120) or key in by_id:
            _deny("FUENTE", "identidad de cita inválida o repetida")
        by_id[key] = citation
    families = set()
    for ref in refs:
        c = by_id.get(ref)
        if c is None or not _same_time(c.get("applicable_at"), applicable):
            _deny("VIGENCIA", "cita ausente o vinculada a otra fecha")
        family = _norm_source(c["url"])
        locator = c.get("official_locator")
        if not family or not _bounded_text(locator, 240):
            _deny("FUENTE", "fuente oficial sin localizador específico")
        if family == "PODER_JUDICIAL":
            if any(not _bounded_text(c.get(k), 120) for k in ("rol", "tribunal", "fecha_resolucion")):
                _deny("JURISPRUDENCIA", "sentencia sin rol, tribunal o fecha")
            if parse_time(c["fecha_resolucion"], "QUIEBRA_JURISPRUDENCIA") > parse_time(applicable):
                _deny("JURISPRUDENCIA", "fallo posterior a la fecha de corte")
        families.add(family)
    if not set(rule.sources) <= families:
        _deny("FUENTE", "faltan familias normativas requeridas")

def evaluate_finances(data):
    """Return reproducible CLP arithmetic, not a distribution or legal conclusion."""
    keys = {"activo_realizable", "pasivo", "costos"}
    if type(data) is not dict or set(data) != keys:
        _deny("FINANZAS", "se requieren tres montos en CLP")
    if any(type(x) is not int or not 0 <= x <= 10**17 for x in data.values()):
        _deny("FINANZAS", "montos CLP enteros fuera de rango")
    net = max(0, data["activo_realizable"] - data["costos"])
    return {"moneda":"CLP", "neto_estimado":net,
            "brecha_pasivo":max(0, data["pasivo"] - net),
            "cobertura_maxima_ppm":None if data["pasivo"] == 0
            else min(1_000_000, net * 1_000_000 // data["pasivo"])}

def _review_payload(e, review, receipt):
    return {"schema":SCHEMA, "module":MODULE, "architecture":ARCHITECTURE,
            "case_id":e["case_id"], "state_id":e["state_id"], "release_id":e["release_id"],
            "action_type":e["action_type"], "author_id":e["author_id"],
            "product_hash":e["product_hash"], "output_sha256":e["output_sha256"],
            "review_sha256":sha256_bytes(canonical(review)),
            "citations_sha256":sha256_bytes(canonical(e.get("legal_citations", []))),
            "evidence_sha256":sha256_bytes(canonical(e.get("evidence", []))),
            "reviewer_id":receipt.get("reviewer_id"), "decision":receipt.get("decision")}

def validate_quiebra(e, reviewer_key, host_review, ledger):
    """Validate an explicitly marked candidate; never enable real cases or final outputs."""
    try:
        if (e.get("module") != MODULE or e.get("final", False) is not False
                or e.get("action_type") not in {"BORRADOR", "ANALISIS"}):
            _deny("ESTADO", "sólo candidato de análisis, no dictamen final")
        case = e.get("case_id")
        if (not _bounded_text(case, 100) or not case.startswith("TEST-")
                or CASE_RE.fullmatch(case) is None):
            _deny("AISLAMIENTO", "sólo expediente TEST-")
        if any(not _bounded_text(e.get(k), 160) for k in ("state_id", "release_id", "author_id")):
            _deny("TRAZA", "estado, versión y autor requeridos")
        out = e["output"]
        if "policia_review" in out or "policia_receipt" in e:
            _deny("AISLAMIENTO", "no se admiten especialidades mezcladas")
        review = out["quiebra_review"]
        if type(review) is not dict or set(review) != {"module_id", "as_of", "facts", "controls", "citation_ids", "finance"}:
            _deny("ESQUEMA", "revisión incompleta o campos no autorizados")
        rule = MODULES.get(review["module_id"])
        if rule is None:
            _deny("MODULO", "módulo no reconocido")
        applicable = review["as_of"]
        if parse_time(applicable, "QUIEBRA_VIGENCIA") > datetime.now(timezone.utc):
            _deny("VIGENCIA", "fecha de corte futura")
        _trace_sources(e.get("legal_citations"), rule, review["citation_ids"], applicable)
        facts = review["facts"]
        if type(facts) is not dict or set(facts) != set(rule.facts):
            _deny("HECHO", "hechos necesarios no individualizados")
        for name, fact in facts.items():
            if (type(fact) is not dict or set(fact) != {"value", "evidence_id"}
                    or not _bounded_text(fact["value"])
                    or not _bounded_text(fact["evidence_id"], 120)
                    or fact["evidence_id"] not in ledger
                    or ledger[fact["evidence_id"]].get("case_id") != case
                    or parse_time(ledger[fact["evidence_id"]]["retrieved_at"], "QUIEBRA_EVIDENCIA") > datetime.now(timezone.utc)):
                _deny("EVIDENCIA", "hecho sin respaldo del mismo expediente")
            _validate_fact_value(name, fact["value"], applicable)
        controls = review["controls"]
        if type(controls) is not dict or set(controls) != CONTROLS:
            _deny("CONTROL", "matriz transversal incompleta")
        for name, check in controls.items():
            if (type(check) is not dict or set(check) != {"status", "reason", "citation_id"}
                    or check["status"] not in STATUSES or not _bounded_text(check["reason"])
                    or check["citation_id"] not in review["citation_ids"]
                    or (name == "vigencia" and check["status"] != "PASS")):
                _deny("CONTROL", "control no acreditado")
        if review["module_id"] == "FINANZAS":
            inputs = {}
            for k in ("activo_realizable", "pasivo", "costos"):
                value = facts[k]["value"]
                if len(value) > 18 or not value.isascii() or not value.isdigit() or str(int(value)) != value:
                    _deny("FINANZAS", "monto CLP no canónico")
                inputs[k] = int(value)
            if canonical(review["finance"]) != canonical(evaluate_finances(inputs)):
                _deny("FINANZAS", "cálculo no reconciliado")
        elif review["finance"] is not None:
            _deny("FINANZAS", "escenario financiero fuera de módulo")
        receipt = e["quiebra_receipt"]
        if type(receipt) is not dict or set(receipt) != {"reviewer_id", "decision", "signature"}:
            _deny("D06", "recibo concursal no reconocido")
        payload = _review_payload(e, review, receipt)
        if (not reviewer_key or not _bounded_text(payload["reviewer_id"], 160)
                or payload["reviewer_id"] == e["author_id"]
                or payload["decision"] != "REVIEWED_TEST_CANDIDATE"
                or not _bounded_text(receipt["signature"], 160)
                or not verify_hmac(payload, receipt["signature"], reviewer_key)):
            _deny("D06", "revisión no auténtica o no vinculada")
        if host_review is None or host_review({
            "review_scope":SCHEMA, "case_id":case, "state_id":e["state_id"],
            "review":review, "module_scope":rule.scope,
            "evidence":e["evidence"], "citations":e["legal_citations"],
            "receipt_context":payload
        }) is not True:
            _deny("D06", "sin revisión material independiente del host")
    except GateError:
        raise
    except Exception as exc:
        raise GateError("QUIEBRA_ESQUEMA", "revisión concursal inválida") from exc
