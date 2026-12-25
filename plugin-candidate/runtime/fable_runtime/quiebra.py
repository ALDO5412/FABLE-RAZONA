"""Stateless Chilean insolvency review over the canonical Fable guard."""
from dataclasses import dataclass
from datetime import date, datetime, timezone
from types import MappingProxyType
from urllib.parse import parse_qs, urlsplit

from .core import CASE_RE, GateError, canonical, parse_time, sha256_bytes, verify_hmac

MODULE = "FABLE_QUIEBRA"
FABLE_QUIEBRA_READY_FOR_CASES = False
ARCHITECTURE = "MEMORY_V2_PR39"
SCHEMA = "FABLE_QUIEBRA_REVIEW_V2"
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
    "CONSUMO": "https://www.bcn.cl/leychile/navegar?idNorma=61438",
    "PENAL": "https://www.bcn.cl/leychile/navegar?idNorma=1984",
    "FRAUDE_PAGOS": "https://www.bcn.cl/leychile/navegar?idNorma=236736",
    "FIRMA_ELECTRONICA": "https://www.bcn.cl/leychile/navegar?idNorma=196640",
    "FINALIDAD_DATOS": "https://www.bcn.cl/leychile/navegar?idNorma=1037366",
    "REDECO": "https://www.bcn.cl/leychile/navegar?idNorma=1204681",
    "BANCOS": "https://www.bcn.cl/leychile/navegar?idNorma=83135",
    "COOPERATIVAS": "https://www.bcn.cl/leychile/navegar?idNorma=221322",
    "SUPERIR": "https://www.superir.gob.cl/biblioteca-digital/normas/",
    "PODER_JUDICIAL": "https://www.pjud.cl/portal-unificado-sentencias",
})

# Canonical specialization taxonomy; discovery inventory, not validated legal rules.
LEGAL_TAXONOMY = MappingProxyType({
    "FQ-01": ("Concursal", ("20.720", "21.563")),
    "FQ-02": ("Obligaciones y contratos", ("Código Civil",)),
    "FQ-03": ("Mandatos y representación", ("Código Civil", "19.496")),
    "FQ-04": ("Consumidor financiero", ("19.496", "20.555", "21.398", "18.010")),
    "FQ-05": ("Datos personales", ("19.628", "21.719", "20.575", "21.680", "Constitución", "Código del Trabajo")),
    "FQ-06": ("Cobranza", ("CPC", "21.320", "18.092", "DFL 707")),
    "FQ-07": ("Prescripción", ("Código Civil", "CPC", "18.092", "Código Tributario")),
    "FQ-08": ("Responsabilidad bancaria", ("20.009", "21.673", "19.496")),
    "FQ-09": ("Patrimonio", ("20.720", "Código Civil", "16.271")),
    "FQ-10": ("Responsabilidad penal y administrativa", ("Código Penal", "21.595", "19.880", "20.285", "Estatuto Administrativo")),
    "FQ-11": ("Prueba electrónica", ("19.799", "20.886")),
    "FQ-12": ("Regulación financiera y cooperativa", ("Ley General de Bancos", "Ley General de Cooperativas", "21.000", "21.236", "21.521")),
})


def legal_taxonomy():
    """Expose discovery metadata without granting source validity or case access."""
    return {
        "architecture": ARCHITECTURE,
        "module": MODULE,
        "validation_status": "PENDIENTE_VALIDACION",
        "ready_for_cases": FABLE_QUIEBRA_READY_FOR_CASES,
        "modules": {key: {"title": title, "inventory": laws}
                    for key, (title, laws) in LEGAL_TAXONOMY.items()},
    }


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
    MANDATOS=spec("Mandatos y cobros en contexto de insolvencia", "producto instrumento cargo hecho_inicial", "CIVIL CONSUMO", "Revisar por producto mandato civil, pago automático y otros títulos. No confundir revocación, oponibilidad y exigibilidad."),
    FINANZAS=spec("Flujos y escenario de recuperación", "periodo activo_realizable pasivo costos", "CONCURSAL", "Calcular flujos CLP sin confundir estimación, prelación y saldo exigible."),
    REVOCATORIA=spec("Acciones revocatorias y efectos civiles", "acto fecha_acto contraparte contraprestacion", "CONCURSAL CIVIL", "Identificar acto, vinculación y hechos relevantes sin imputar fraude."),
    LABORAL=spec("Relaciones laborales y créditos", "vinculo remuneraciones termino cotizaciones", "CONCURSAL LABORAL", "Conciliar antecedentes laborales, previsionales y posibles preferencias."),
    TRIBUTARIO=spec("Obligaciones y créditos tributarios", "impuesto periodo acto_fiscal saldo", "CONCURSAL TRIBUTARIO", "Separar determinación, exigibilidad, impugnación y privilegio."),
    SUCESIONES=spec("Sucesiones, cesiones y patrimonio concursal", "fecha_fallecimiento calidad_invocada titulo_sucesorio inventario cesiones individualizacion_cuota", "CIVIL CONCURSAL", "Separar titularidad y cuota hereditaria de bienes singulares; contrastar pasivo hereditario y efectos concursales sin presumir dominio ni oponibilidad."),
    EXTINCION=spec("Extinción de obligaciones y saldos insolutos", "resolucion_termino fecha_termino firmeza obligaciones excepciones garantes", "CIVIL CONCURSAL", "Distinguir modo civil de extinción, término concursal, excepciones, mala fe y alcance respecto de garantes; no presume extinción universal."),
    TRANSFRONTERIZA=spec("Insolvencia transfronteriza", "estado_origen resolucion_extranjera representacion_extranjera centro_intereses bienes_en_chile pretension_reconocimiento", "CONCURSAL PROCESAL", "Separar acceso, reconocimiento, carácter principal o no principal, medidas y alcance territorial; no presume eficacia automática."),
    FRAUDE_PAGOS=spec("Operaciones electrónicas impugnadas", "operacion aviso reclamo denuncia autorizacion", "FRAUDE_PAGOS", "Distinguir fraude en pagos de impugnación del contrato; contrastar plazos, prueba y régimen temporal."),
    PRUEBA_ELECTRONICA=spec("Prueba electrónica", "documento firma identidad integridad", "FIRMA_ELECTRONICA CIVIL", "Distinguir autenticación, consentimiento, integridad y valor probatorio."),
    FINALIDAD_DATOS=spec("Finalidad de datos comerciales", "dato finalidad destinatario fecha_comunicacion", "FINALIDAD_DATOS", "Contrastar finalidad crediticia, destinatario y restricciones; no inferir extinción de deuda."),
    COBRANZA_EXTRAJUDICIAL=spec("Cobranza extrajudicial", "acreedor obligacion gestiones canales etapa", "CONSUMO PROCESAL", "Contrastar frecuencia, separación, privacidad, procedimiento judicial y pago directo conforme a normas vigentes."),
    REGISTRO_DEUDA=spec("Registro de Deuda Consolidada", "obligacion reportante dato acceso solicitud", "REDECO", "Distinguir reporte, acceso, consentimiento, cuotas, rectificación y cancelación; verificar implementación gradual."),
    VALIDEZ_CONTRACTUAL=spec("Validez contractual", "contrato partes consentimiento objeto causa", "CIVIL", "Distinguir formación, vicios, nulidad, prueba y efectos restitutorios."),
    JUICIO_EJECUTIVO=spec("Juicio ejecutivo", "titulo obligacion notificacion etapa defensa", "PROCESAL CIVIL", "Contrastar mérito ejecutivo, exigibilidad, excepciones, plazos y embargo."),
    REGULACION_BANCARIA=spec("Regulación bancaria", "entidad producto contrato conducta reclamo", "BANCOS CONSUMO", "Identificar competencia fiscalizadora y normativa específica aplicable sin presumir infracción."),
    REGULACION_COOPERATIVA=spec("Regulación cooperativa", "entidad calidad_socio producto contrato conducta", "COOPERATIVAS CIVIL", "Distinguir relación societaria y crediticia, autoridad competente y normas concurrentes."),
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
               "1984":"PENAL", "61438":"CONSUMO", "83135":"BANCOS", "221322":"COOPERATIVAS", "1204681":"REDECO", "236736":"FRAUDE_PAGOS", "196640":"FIRMA_ELECTRONICA", "1037366":"FINALIDAD_DATOS"}
        observed = q.get("idNorma", []) + q.get("i", [])
        legal = q.get("idLey", [])
        if observed and legal:
            _deny("FUENTE", "identificadores normativos ambiguos")
        if observed and len(observed) == 1:
            return ids.get(observed[0])
        if len(legal) == 1 and legal[0] in {"20009", "19799", "20575"}:
            return {"20009":"FRAUDE_PAGOS", "19799":"FIRMA_ELECTRONICA", "20575":"FINALIDAD_DATOS"}[legal[0]]
        if legal == ["21680"]:
            return "REDECO"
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

# Case-independent intake axes; these are review requirements, not legal decisions.
COMMON_AXES = ("regimen_temporal", "etapa_procesal", "excepcion_o_regla_concurrente")
ROUTE_AXES = MappingProxyType({
    "RENEGOCIACION": ("calidad_persona_deudora", "obligaciones_diversas",
                      "mora_en_dias_corridos", "exigibilidad", "umbral_uf",
                      "notificacion_liquidacion_simplificada",
                      "otro_ejecutivo_y_origen_laboral", "obligaciones_excluidas"),
    "MANDATOS": ("tipo_y_titulo_del_cargo", "formalidad_de_otorgamiento",
                 "conocimiento_o_recepcion", "ciclo_de_pago", "acto_ya_ejecutado",
                 "tercero_y_buena_fe", "compensacion_u_otro_titulo", "deuda_impugnada",
                 "liquidacion_del_mandante_o_mandatario"),
    "REVOCATORIA": ("fecha_inicio_concursal", "tipo_de_acto", "vinculacion_de_partes",
                    "onerosidad_y_pago", "perjuicio", "plazo_de_accion"),
    "FRAUDE_PAGOS": ("ambito_legal", "plazo_aviso_reclamo", "respaldo_denuncia", "carga_probatoria", "autenticacion_y_consentimiento", "normativa_cmf_vigente"),
    "PRUEBA_ELECTRONICA": ("tipo_firma", "solemnidades", "atribucion", "valor_probatorio"),
    "FINALIDAD_DATOS": ("finalidad_crediticia", "destinatario_autorizado", "restricciones_comunicacion", "normas_concurrentes"),
    "COBRANZA_EXTRAJUDICIAL": ("frecuencia_telefonica_visitas", "frecuencia_otros_medios", "separacion_gestiones", "horario_habil", "privacidad_terceros", "apariencia_judicial", "registro_gestiones", "inicio_procedimiento_judicial", "pago_directo"),
    "REGISTRO_DEUDA": ("implementacion_gradual", "obligacion_reportable", "consentimiento_acceso", "finalidad_acceso", "exigibilidad_o_extincion_por_cuota", "prescripcion", "exactitud_dato", "rectificacion_y_cancelacion", "plazos_respuesta"),
    "VALIDEZ_CONTRACTUAL": ("capacidad", "existencia_consentimiento", "vicios_consentimiento", "objeto_y_causa_licitos", "solemnidades", "tipo_nulidad", "legitimacion_y_plazo", "carga_probatoria", "restituciones"),
    "JUICIO_EJECUTIVO": ("merito_ejecutivo", "liquidez", "exigibilidad", "prescripcion", "notificacion_y_requerimiento", "plazo_oposicion", "excepciones", "embargabilidad", "tercerias"),
    "REGULACION_BANCARIA": ("entidad_fiscalizada", "producto_regulado", "norma_cmf_especifica", "version_norma_cmf", "deber_contractual", "evidencia_incumplimiento", "competencia_y_remedio"),
    "REGULACION_COOPERATIVA": ("calidad_socio", "naturaleza_obligacion", "estatutos", "regimen_fiscalizacion", "normativa_sectorial", "mandato_y_descuento", "normas_consumidor_concurrentes"),
    "EXTINCION": ("alcance_subjetivo", "obligaciones_excluidas", "mala_fe"),
})
DECISIONS = frozenset(("PROCEDE", "NO_PROCEDE", "CAMBIA_VIA", "CAMBIA_PLAZO",
                       "CAMBIA_ALCANCE", "SIN_CAMBIO"))
AXIS_STATES = frozenset(("CONFIRMADO", "REFUTADO", "PENDIENTE", "CONTROVERTIDO", "NO_APLICA"))
HOST_CHECKS = ("rutas_concurrentes", "vigencia_y_transicion", "excepciones",
               "trazabilidad_y_contradictorio", "consecuencia_y_plazo", "cierre_coherente")


def contrast_axes(module_id):
    rule = MODULES[module_id]
    return tuple(dict.fromkeys((*rule.facts, *COMMON_AXES, *ROUTE_AXES.get(module_id, ()))))


def _validate_contrast(review, facts, ledger, case):
    contrast = review["contrast"]
    keys = {"status", "axes"}
    if type(contrast) is not dict or set(contrast) != keys:
        _deny("CONTRASTE", "falta matriz de variables determinantes")
    rows = contrast["axes"]
    required = set(contrast_axes(review["module_id"]))
    if (type(rows) is not dict or not required <= rows.keys() or len(rows) > 64
            or any(not _bounded_text(key, 120) for key in rows)):
        _deny("CONTRASTE", "faltan variables de la ruta o de contraste transversal")
    unresolved = False
    material = False
    for key, row in rows.items():
        if (type(row) is not dict
                or set(row) != {"question", "state", "if_yes", "if_no",
                               "evidence_ids", "citation_ids", "next_step"}
                or not _bounded_text(row["question"], 800)
                or type(row["state"]) is not str or row["state"] not in AXIS_STATES
                or not _names(row["citation_ids"])
                or not set(row["citation_ids"]) <= set(review["citation_ids"])):
            _deny("CONTRASTE", "variable sin pregunta, estado o fundamento normativo vinculado")
        evidence = row["evidence_ids"]
        if (type(evidence) is not list or (evidence and not _names(evidence))
                or any(ref not in ledger or ledger[ref].get("case_id") != case for ref in evidence)):
            _deny("CONTRASTE", "evidencia de variable no pertenece al expediente")
        state = row["state"]
        next_step = row["next_step"]
        if state == "NO_APLICA":
            # Non-applicability is itself a proposition for independent host review.
            if (not _bounded_text(next_step, 1200) or row["if_yes"] is not None
                    or row["if_no"] is not None or not evidence):
                _deny("CONTRASTE", "no aplicabilidad sin evidencia y fundamento")
        else:
            for branch in (row["if_yes"], row["if_no"]):
                if (type(branch) is not dict or set(branch) != {"decision", "effect"}
                        or type(branch["decision"]) is not str or branch["decision"] not in DECISIONS
                        or not _bounded_text(branch["effect"], 1200)):
                    _deny("CONTRASTE", "faltan las consecuencias concretas de ambos escenarios")
            yes, no = row["if_yes"], row["if_no"]
            if (" ".join(yes["effect"].casefold().split()) == " ".join(no["effect"].casefold().split())
                    or yes["decision"] == no["decision"] == "SIN_CAMBIO"):
                _deny("CONTRASTE", "los escenarios no justifican una diferencia material")
            material = True
            if state in {"PENDIENTE", "CONTROVERTIDO"}:
                unresolved = True
                if not _bounded_text(next_step, 1200):
                    _deny("CONTRASTE", "falta diligencia concreta para resolver la variable")
                if state == "CONTROVERTIDO" and len(evidence) < 2:
                    _deny("CONTRASTE", "contradicción sin evidencia de ambas posiciones")
            elif not evidence or next_step is not None:
                _deny("CONTRASTE", "estado resuelto sin respaldo o con diligencia abierta")
        if key in facts and facts[key]["evidence_id"] not in evidence:
            _deny("CONTRASTE", "la matriz no preserva el respaldo del hecho de entrada")
    expected = "CONDICIONAL" if unresolved else "CONTRASTADO_TEST"
    if not material or contrast["status"] != expected:
        _deny("CONTRASTE", "la salida no refleja las variables materiales pendientes")
    return expected


def module_checklist(module_id):
    """Structured intake for the existing Fable client; not a second reasoning engine."""
    if type(module_id) is not str or module_id not in MODULES:
        _deny("MODULO", "módulo no reconocido")
    row = MODULES[module_id]
    return {"module":MODULE, "id":module_id, "title":row.name, "scope":row.scope,
            "required_facts":row.facts, "required_contrast_axes":contrast_axes(module_id), "required_controls":tuple(sorted(CONTROLS)),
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
        if type(review) is not dict or set(review) != {"module_id", "as_of", "facts", "controls", "citation_ids", "finance", "contrast"}:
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
        contrast_status = _validate_contrast(review, facts, ledger, case)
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
        # Existing independent callback and HMAC receipt; V2 denies a generic boolean
        # acknowledgement. The host must attest the exact reviewed content and axes.
        result = None if host_review is None else host_review({
            "review_scope":SCHEMA, "case_id":case, "state_id":e["state_id"],
            "review":review, "module_scope":rule.scope,
            "output":out, "evidence":e["evidence"], "citations":e["legal_citations"],
            "required_checks":HOST_CHECKS, "receipt_context":payload
        })
        expected = {"review_sha256":payload["review_sha256"],
                    "output_sha256":payload["output_sha256"],
                    "axes_reviewed":sorted(review["contrast"]["axes"]),
                    "checks":{name:"PASS" for name in HOST_CHECKS},
                    "status":contrast_status}
        if type(result) is not dict or result != expected:
            _deny("D06", "sin acreditación material independiente del contraste completo")
    except GateError:
        raise
    except Exception as exc:
        raise GateError("QUIEBRA_ESQUEMA", "revisión concursal inválida") from exc
