"""FABLE TRIBUTARIO: stateless, draft-only specialization of MEMORY_V2_PR39."""
import re
from dataclasses import dataclass
from datetime import date, datetime, timezone
from fractions import Fraction
from types import MappingProxyType
from urllib.parse import parse_qs, urlsplit

from .core import CASE_RE, GateError, canonical, parse_time, require_sha, sha256_bytes, verify_hmac
from .quiebra import MODULES as QUIEBRA_MODULES

MODULE = "FABLE_TRIBUTARIO"
SCHEMA = "FABLE_TRIBUTARIO_REVIEW_V1"
VERSION = "CL-TAX-ARITHMETIC-V1"
ARCHITECTURE = "MEMORY_V2_PR39"
FABLE_TRIBUTARIO_READY_FOR_CASES = False
MAX_CLP = 10**16
IVA_19_CHECKED_FROM = date(2026, 3, 5)  # Version cotejada del DL 825; no infiere la tasa histórica.
TEST_TAXPAYER = re.compile(r"TEST-TAX-[A-Z0-9-]{4,56}\Z")
PERIOD = re.compile(r"\d{4}-(?:0[1-9]|1[0-2])\Z", re.ASCII)
CONTROLS = frozenset(("vigencia", "sujeto", "periodo", "respaldo", "redondeo"))
HOSTS = frozenset(("sii.cl", "www.sii.cl", "tta.cl", "www.tta.cl", "www.tgr.cl", "tgr.cl"))
NORM = MappingProxyType({"28367":"HERENCIAS", "128563":"TERRITORIAL", "1984":"PENAL", "6374":"CT", "1207746":"CUMPLIMIENTO", "6368":"RENTA",
                         "6369":"IVA", "1210921":"IVA", "172986":"CIVIL",
                         "1974":"COMERCIO", "1058072":"CONCURSAL"})
OFFICIAL = MappingProxyType({
    "HERENCIAS":"https://www.bcn.cl/leychile/navegar?idNorma=172986&idParte=8720755",
    "TERRITORIAL":"https://www.bcn.cl/leychile/navegar?idNorma=128563",
    "PENAL":"https://www.bcn.cl/leychile/navegar?idNorma=1984",
    "CGR":"https://www.contraloria.cl/",
    "CT":"https://www.bcn.cl/leychile/navegar?idNorma=6374",
    "CUMPLIMIENTO":"https://www.bcn.cl/leychile/navegar?idNorma=1207746",
    "RENTA":"https://www.bcn.cl/leychile/navegar?idNorma=6368",
    "IVA":"https://www.bcn.cl/leychile/navegar?idNorma=1210921",
    "CIVIL":"https://www.bcn.cl/leychile/navegar?idNorma=172986",
    "COMERCIO":"https://www.bcn.cl/leychile/navegar?idNorma=1974",
    "CONCURSAL":"https://www.bcn.cl/leychile/navegar?idNorma=1058072",
    "SII":"https://www.sii.cl/",
    "TGR":"https://www.tgr.cl/",
    "TTA":"https://www.tta.cl/jurisprudencia/",
    "PJUD":"https://www.pjud.cl/portal-unificado-sentencias",
})

@dataclass(frozen=True)
class Rule:
    title: str
    facts: tuple[str, ...]
    sources: tuple[str, ...]
    computation: str | None
    link: str | None

def rule(title, facts, sources, calc=None, link=None):
    return Rule(title, tuple(facts.split()), tuple(sources.split()), calc, link)

MODULES = MappingProxyType(dict(
    SUJETO_PERIODO=rule("Sujeto, domicilio y período", "sujeto domicilio actividad periodo", "CT"),
    REGIMEN_RENTA=rule("Régimen de renta", "regimen ejercicio ingresos vinculacion", "CT RENTA"),
    BASE_RENTA=rule("Conciliación de base de renta", "balance ajustes perdidas", "RENTA", "BASE_RENTA"),
    IVA_DTE=rule("IVA general por operación", "documento operacion base_clp", "IVA", "IVA_GENERAL"),
    IVA_F29=rule("Conciliación mensual de IVA", "rcv periodo debito credito remanente", "IVA CT", "IVA_SALDO"),
    FACTURAS_RCV=rule("Facturas, notas de crédito y conciliación RCV", "factura recepcion rcv", "IVA CT", "DIFERENCIA", "FABLE_FACTURAS"),
    PPM=rule("Pagos provisionales mensuales", "actividad periodo base_clp tasa", "RENTA", "TASA_BASE"),
    HONORARIOS=rule("Honorarios y retención", "boleta pago pagador tasa", "RENTA", "TASA_BASE"),
    RENTA_PERSONAL=rule("Renta de personas, tramos y créditos", "residencia base_clp tabla creditos", "RENTA", "TRAMOS"),
    RENTA_EMPRESA=rule("Primera categoría y pagos acreditados", "regimen base_clp tasa anticipos", "RENTA", "IMPUESTO_SALDO"),
    CAPITAL_PROPIO=rule("Capital propio y conciliación patrimonial", "activos pasivos ajustes", "RENTA CIVIL", "CAPITAL_NETO", "FABLE_CIVIL"),
    DEPRECIACION=rule("Depreciación y vida útil", "activo fecha_inicio vida_util residual", "RENTA", "DEPRECIACION_LINEAL"),
    PERDIDAS_CREDITOS=rule("Pérdidas, arrastres y créditos", "origen saldo ejercicio imputacion", "RENTA CT", "SALDOS"),
    PLAZOS=rule("Prescripción y plazos tributarios", "hito unidad regla suspensiones", "CT"),
    FISCALIZACION=rule("Fiscalización y liquidación administrativa", "acto notificacion requerimiento descargos", "CT"),
    RECLAMOS=rule("Reposiciones y reclamos TTA", "acto via tribunal notificacion", "CT"),
    REAJUSTES=rule("Conciliación de reajustes, intereses y multas", "acto principal cargos pagos", "CT", "SALDOS"),
    CONTRATOS=rule("Contratos, sociedades y actos patrimoniales", "acto contrato partes contraprestacion", "CT CIVIL COMERCIO", link="FABLE_CIVIL"),
    CONCURSAL=rule("Créditos y contingencias tributarias en insolvencia", "resolucion credito verificacion preferencia", "CT CONCURSAL", link="FABLE_QUIEBRA"),
    HERENCIAS_DONACIONES=rule("Herencias, cesiones y donaciones", "acto fecha_devengo vinculo inventario valorizacion asignacion exencion donaciones_previas", "HERENCIAS CIVIL", None, "FABLE_CIVIL"),
    INMOBILIARIA=rule("Tributación inmobiliaria", "hecho_gravado inmueble titulo fecha_operacion avaluo costo tributacion_arriendo exenciones", "TERRITORIAL RENTA CIVIL", None, "FABLE_CIVIL"),
    PLANIFICACION_LICITA=rule("Planificación tributaria lícita", "alternativas proposito_economico sustancia validez_civil efecto_patrimonial analisis_antielusivo", "CT RENTA CIVIL", None, "FABLE_CIVIL"),
    COBRANZA_FISCAL=rule("Cobranza fiscal", "titulo_ejecutivo requerimiento notificacion convenio embargo excepciones", "CT TGR"),
    PENAL_TRIBUTARIO=rule("Responsabilidad penal tributaria", "hecho fecha_hecho tipo_invocado persona evidencia_cargo evidencia_descargo via_procesal", "CT PENAL"),
    INTERNACIONAL=rule("Tributación internacional", "jurisdiccion residencia fuente_renta renta establecimiento_permanente convenio credito_exterior", "CT RENTA SII"),
    ANTIELUSION=rule("Control antielusivo y de cumplimiento", "actos proposito_economico contraprestacion vinculos simulacion abuso descargos", "CT CIVIL"),
    AUDITORIA_TRIBUTARIA=rule("Auditoría tributaria", "alcance declaraciones libro conciliacion diferencia materialidad contingencia", "CT IVA", None, "FABLE_FACTURAS"),
    SECTOR_PUBLICO=rule("Tributación del sector público", "organismo potestad tipo_operacion hecho_gravado retencion respaldo exenciones", "CT IVA CGR"),
    EVALUACION=rule("Auditoría y evaluación económica", "escenario flujos horizonte tasa", "CT", "VAN"),
))

def deny(gate, reason):
    raise GateError("TRIBUTARIO_"+gate, reason)

def text(value, maximum=4096):
    return type(value) is str and 0 < len(value) <= maximum and bool(value.strip())

def _money(value, *, signed=False):
    if type(value) is not int or not (-MAX_CLP if signed else 0) <= value <= MAX_CLP:
        deny("MONTO", "monto CLP entero fuera de rango")
    return value

def _bps(value, maximum=10000):
    if type(value) is not int or not 0 <= value <= maximum:
        deny("TASA", "tasa entera en puntos base fuera de rango")
    return value

def round_clp(value):
    """Round exact rational pesos, halves away from zero, one step only."""
    num, den = value.numerator, value.denominator
    return (-1 if num < 0 else 1) * ((2*abs(num)+den)//(2*den))

def _keys(mapping, fields):
    if type(mapping) is not dict or set(mapping) != set(fields.split()):
        deny("CALCULO", "campos de cálculo no reconocidos")

def _scaled(amount, bps):
    return round_clp(Fraction(_money(amount)*_bps(bps), 10000))

def _schedule(base, segments):
    if type(segments) is not list or not 1 <= len(segments) <= 12:
        deny("TRAMOS", "tabla de tramos no reconocida")
    prev, previous_rate, amount, total = 0, 0, Fraction(), _money(base)
    for i, row in enumerate(segments):
        _keys(row, "to_clp bps")
        upper, rate = row["to_clp"], _bps(row["bps"])
        if rate < previous_rate:
            deny("TRAMOS", "tasas no monotónicas")
        previous_rate = rate
        if i == len(segments)-1 and upper is None:
            amount += Fraction(max(0,total-prev)*rate, 10000)
            return round_clp(amount)
        if type(upper) is not int or not prev < upper <= MAX_CLP:
            deny("TRAMOS", "límite de tramo inválido")
        amount += Fraction(max(0,min(upper,total)-prev)*rate, 10000)
        prev = upper
    deny("TRAMOS", "falta tramo final abierto")

def compute(operation, values):
    """Arithmetic only. Except standard IVA, rates and eligibilities are reviewed inputs."""
    trace = {"version":VERSION, "operation":operation, "currency":"CLP",
             "rounding":"HALF_AWAY_FROM_ZERO", "inputs_sha256":sha256_bytes(canonical(values))}
    if operation == "IVA_GENERAL":
        _keys(values, "base_clp")
        base = _money(values["base_clp"])
        tax = _scaled(base, 1900)
        result = {"iva_clp":tax,"total_clp":base+tax,"rate_bps":1900}
    elif operation == "IVA_SALDO":
        _keys(values, "debit_clp credit_clp adjusted_carry_clp")
        net = _money(values["debit_clp"])-_money(values["credit_clp"])-_money(values["adjusted_carry_clp"])
        result = {"saldo_clp":net,"pago_estimado_clp":max(0,net),"remanente_estimado_clp":max(0,-net)}
    elif operation == "BASE_RENTA":
        _keys(values, "resultado_clp agregados_clp deducciones_clp")
        result = {"base_estimada_clp":_money(values["resultado_clp"],signed=True)+_money(values["agregados_clp"])-_money(values["deducciones_clp"])}
    elif operation == "CAPITAL_NETO":
        _keys(values, "activo_clp pasivo_clp ajustes_clp")
        result = {"capital_estimado_clp":_money(values["activo_clp"])-_money(values["pasivo_clp"])+_money(values["ajustes_clp"],signed=True)}
    elif operation == "DIFERENCIA":
        _keys(values, "ledger_clp register_clp")
        result = {"diferencia_clp":_money(values["ledger_clp"],signed=True)-_money(values["register_clp"],signed=True)}
    elif operation == "TASA_BASE":
        _keys(values, "base_clp rate_bps")
        result = {"importe_estimado_clp":_scaled(values["base_clp"],values["rate_bps"])}
    elif operation in {"TRAMOS","IMPUESTO_SALDO"}:
        _keys(values, "base_clp tramos credits_clp" if operation=="TRAMOS" else "base_clp rate_bps credits_clp")
        amount = _schedule(values["base_clp"],values["tramos"]) if operation=="TRAMOS" else _scaled(values["base_clp"],values["rate_bps"])
        result = {"impuesto_bruto_estimado_clp":amount,"saldo_estimado_clp":amount-_money(values["credits_clp"])}
    elif operation == "DEPRECIACION_LINEAL":
        _keys(values, "costo_clp residual_clp vida_meses meses")
        cost, residual = _money(values["costo_clp"]), _money(values["residual_clp"])
        life, months = values["vida_meses"], values["meses"]
        if residual>cost or type(life) is not int or type(months) is not int or not 1<=life<=1200 or not 0<=months<=life:
            deny("DEPRECIACION","vida, residual o meses inválidos")
        applied = round_clp(Fraction((cost-residual)*months,life))
        result = {"depreciacion_acumulada_clp":applied,"valor_restante_clp":cost-applied}
    elif operation == "SALDOS":
        _keys(values, "principal_clp additions_clp credits_clp")
        result = {"saldo_clp":_money(values["principal_clp"])+_money(values["additions_clp"])-_money(values["credits_clp"])}
    elif operation == "VAN":
        _keys(values, "flujos_clp tasa_bps")
        flows, rate = values["flujos_clp"], _bps(values["tasa_bps"],100000)
        if type(flows) is not list or not 2<=len(flows)<=41:
            deny("VAN","se requiere inversión inicial y hasta 40 períodos")
        factor = Fraction(10000,10000+rate)
        result = {"van_estimado_clp":round_clp(sum((_money(x,signed=True)*factor**i for i,x in enumerate(flows)),Fraction()))}
    else:
        deny("CALCULO","operación no admitida")
    return dict(trace,result=result)

def checklist(module_id):
    if type(module_id) is not str or module_id not in MODULES:
        deny("MODULO","módulo no reconocido")
    row = MODULES[module_id]
    return {"id":module_id,"title":row.title,"required_facts":row.facts,
            "computation":row.computation,"canonical_link":row.link,
            "sources":tuple(OFFICIAL[x] for x in row.sources),
            "ready_for_cases":FABLE_TRIBUTARIO_READY_FOR_CASES}

def _source_family(raw):
    u = urlsplit(raw)
    if u.scheme!="https" or u.username or u.password or u.port not in (None,443) or u.fragment:
        deny("FUENTE","origen inválido")
    if u.hostname in {"bcn.cl","www.bcn.cl"} and u.path.lower() in {"/leychile/navegar","/leychile/navegar/imprimir"}:
        q = parse_qs(u.query)
        nums = q.get("idNorma",[])+q.get("i",[])
        if q.get("idLey"):
            if nums or len(q["idLey"])!=1:
                deny("FUENTE","identificador normativo ambiguo")
            return {"21713":"CUMPLIMIENTO","20720":"CONCURSAL"}.get(q["idLey"][0])
        if nums == ["172986"] and q.get("idParte") in (["8720755"], ["8720756"]):
            return "HERENCIAS"
        return NORM.get(nums[0]) if len(nums)==1 else None
    if u.hostname in {"www.sii.cl","sii.cl"}:
        return "SII"
    if u.hostname in {"www.tgr.cl","tgr.cl"}:
        return "TGR"
    if u.hostname in {"www.tta.cl","tta.cl"}:
        return "TTA"
    if u.hostname in {"www.pjud.cl","pjud.cl","juris.pjud.cl"}:
        return "PJUD"
    if u.hostname in {"www.contraloria.cl", "contraloria.cl"}:
        return "CGR"
    return None

def _date(value, gate):
    if not text(value,10):
        deny(gate,"fecha ISO inválida")
    try:
        result=date.fromisoformat(value)
        if result.isoformat()!=value:
            deny(gate,"fecha ISO inválida")
        return result
    except ValueError as exc:
        if isinstance(exc,GateError):
            raise
        raise GateError("TRIBUTARIO_"+gate,"fecha ISO inválida") from exc

def _sources(e, review, row):
    citations, refs = e.get("legal_citations"), review["citation_ids"]
    if (type(citations) is not list or not 0<len(citations)<=64
        or type(refs) is not list or not 0<len(refs)<=64
        or not all(text(x,120) for x in refs) or len(refs)!=len(set(refs))):
        deny("FUENTE","citas no vinculadas")
    index = {}
    for c in citations:
        ident=c.get("citation_id")
        if not text(ident,120) or ident in index:
            deny("FUENTE","referencia no única")
        index[ident]=c
    # Legal applicability is explicit and must match the cutoff; canonical core verifies version dates, bytes and reviewed meaning.
    until=parse_time(review["as_of"],"TRIBUTARIO_VIGENCIA")
    families=set()
    for ref in refs:
        c=index.get(ref)
        if (c is None or not text(c.get("official_locator"),240)
            or parse_time(c.get("applicable_at"),"TRIBUTARIO_VIGENCIA")!=until):
            deny("FUENTE","cita sin localizador o con otra fecha")
        family=_source_family(c["url"])
        if family is None:
            deny("FUENTE","familia oficial no reconocida")
        if family in {"TTA","PJUD"}:
            if not text(c.get("rol"),120) or not text(c.get("tribunal"),160):
                deny("JURISPRUDENCIA","falta identidad judicial")
            if _date(c.get("fecha_resolucion"),"JURISPRUDENCIA")>until.date():
                deny("JURISPRUDENCIA","decisión posterior al corte")
            require_sha(c.get("document_sha256"),"TRIBUTARIO_JURISPRUDENCIA")
        families.add(family)
    if not set(row.sources)<=families:
        deny("FUENTE","faltan familias normativas")

def _link(e, review, row):
    links=review["linked_reviews"]
    if type(links) is not list or len(links)!=(1 if row.link else 0):
        deny("ENLACE","proyección nativa no individualizada")
    if not row.link:
        return None
    ref=links[0]
    _keys(ref,"source case_id state_id taxpayer_id period reference_id artifact_sha256 conclusion")
    scope={"source":row.link,"case_id":e["case_id"],"state_id":e["state_id"],
           "taxpayer_id":review["taxpayer_id"],"period":review["period"]}
    if any(ref[k]!=v for k,v in scope.items()) or not text(ref["reference_id"],120):
        deny("AISLAMIENTO","proyección pertenece a otro ámbito")
    require_sha(ref["artifact_sha256"],"TRIBUTARIO_ENLACE")
    expected={"FABLE_CIVIL":"CIVIL_REVIEWED_TEST","FABLE_QUIEBRA":"QUIEBRA_REVIEWED_TEST",
              "FABLE_FACTURAS":"DOCUMENTARY_CHAIN_COMPLETE"}[row.link]
    if ref["conclusion"]!=expected:
        deny("ENLACE","fuente enlazada no concluyente")
    if row.link=="FABLE_QUIEBRA":
        if QUIEBRA_MODULES.get("Q17")!="efectos_tributarios_laborales":
            deny("ENLACE","contrato canónico concursal incompatible")
        return "Q17"
    return row.link

def receipt_payload(e, review, receipt):
    return {"schema":SCHEMA,"module":MODULE,"architecture":ARCHITECTURE,
            "case_id":e["case_id"],"state_id":e["state_id"],"release_id":e["release_id"],
            "author_id":e["author_id"],"action_type":e["action_type"],
            "product_hash":e["product_hash"],"output_sha256":e["output_sha256"],
            "review_sha256":sha256_bytes(canonical(review)),
            "evidence_sha256":sha256_bytes(canonical(e["evidence"])),
            "citations_sha256":sha256_bytes(canonical(e["legal_citations"])),
            "reviewer_id":receipt["reviewer_id"],"decision":receipt["decision"]}

def validate_tributario(e, reviewer_key, host_review, ledger):
    """Validate a test-only native review with canonical ledger and host attestations."""
    try:
        if (e.get("module")!=MODULE or e.get("final",False) is not False
            or e.get("action_type") not in {"BORRADOR","ANALISIS"}):
            deny("ESTADO","sólo análisis candidato no final")
        case=e.get("case_id")
        if not text(case,100) or not case.startswith("TEST-") or not CASE_RE.fullmatch(case):
            deny("AISLAMIENTO","sólo expediente TEST")
        if not all(text(e.get(k),160) for k in ("state_id","release_id","author_id")):
            deny("TRAZA","faltan estado, versión o autor")
        out=e["output"]
        if {"policia_review","quiebra_review"}&out.keys() or {"policia_receipt","quiebra_receipt"}&e.keys():
            deny("AISLAMIENTO","integre especialidades exclusivamente mediante proyección")
        review=out["tributario_review"]
        _keys(review,"module_id taxpayer_id period as_of facts controls citation_ids computation linked_reviews")
        row=MODULES.get(review["module_id"])
        if row is None:
            deny("MODULO","módulo desconocido")
        tenant,period=review["taxpayer_id"],review["period"]
        if (not text(tenant,65) or not TEST_TAXPAYER.fullmatch(tenant)
            or not text(period,7) or not PERIOD.fullmatch(period)):
            deny("AISLAMIENTO","contribuyente TEST y período válidos obligatorios")
        cutoff=parse_time(review["as_of"],"TRIBUTARIO_VIGENCIA")
        if cutoff>datetime.now(timezone.utc) or _date(period+"-01","PERIODO")>cutoff.date():
            deny("VIGENCIA","fecha de corte o período futuro")
        if cutoff.date().isoformat()[:7]!=period:
            deny("PERIODO","fecha jurídica de corte debe pertenecer al período analizado")
        if row.computation=="IVA_GENERAL" and cutoff.date()<IVA_19_CHECKED_FROM:
            deny("VIGENCIA","período anterior a la versión cotejada para IVA general")
        _sources(e,review,row)
        facts=review["facts"]
        if type(facts) is not dict or set(facts)!=set(row.facts):
            deny("HECHO","antecedentes incompletos")
        # Check every ledger row, not just those cited in facts.
        for ev in ledger.values():
            if (ev.get("case_id")!=case or ev.get("taxpayer_id")!=tenant or ev.get("period")!=period):
                deny("AISLAMIENTO","evidencia cruzada por expediente, contribuyente o período")
            if parse_time(ev.get("retrieved_at"),"TRIBUTARIO_EVIDENCIA")>datetime.now(timezone.utc):
                deny("EVIDENCIA","recuperación futura")
        for f in facts.values():
            if type(f) is not dict or set(f)!={"value","evidence_id"} or not text(f["value"]) or not text(f["evidence_id"],120) or f["evidence_id"] not in ledger:
                deny("EVIDENCIA","hecho sin apoyo documental trazable")
        if "periodo" in facts and facts["periodo"]["value"]!=period:
            deny("PERIODO","fecha declarada no coincide con el alcance")
        controls=review["controls"]
        if type(controls) is not dict or set(controls)!=CONTROLS:
            deny("CONTROL","matriz incompleta")
        for name,c in controls.items():
            if (type(c) is not dict or set(c)!={"status","reason","citation_id"} or not text(c["reason"])
                or c["citation_id"] not in review["citation_ids"]
                or c["status"] not in ("PASS","NOT_APPLICABLE")
                or (c["status"]!="PASS" and (name!="redondeo" or row.computation))):
                deny("CONTROL","control tributario no validado")
        linked=_link(e,review,row)
        calc=review["computation"]
        if row.computation is None:
            if calc is not None:
                deny("CALCULO","cálculo no permitido para este módulo")
        else:
            _keys(calc,"operation values input_evidence result")
            if calc["operation"]!=row.computation:
                deny("CALCULO","regla de cálculo incorrecta")
            inp=calc["input_evidence"]
            if (type(calc["values"]) is not dict or type(inp) is not dict or set(inp)!=set(calc["values"])
                or any(type(x) is not str or x not in ledger for x in inp.values())):
                deny("EVIDENCIA","dato de cálculo no vinculado")
            if "base_clp" in facts and facts["base_clp"]["value"]!=str(calc["values"].get("base_clp")):
                deny("CALCULO","base no conciliada con el hecho")
            if canonical(calc["result"])!=canonical(compute(row.computation,calc["values"])):
                deny("CALCULO","resultado difiere del recálculo")
        r=e["tributario_receipt"]
        _keys(r,"reviewer_id decision signature")
        payload=receipt_payload(e,review,r)
        if (not reviewer_key or not text(r["reviewer_id"],160) or r["reviewer_id"]==e["author_id"]
            or r["decision"]!="REVIEWED_TEST_CANDIDATE" or not text(r["signature"],128)
            or not verify_hmac(payload,r["signature"],reviewer_key)):
            deny("D06","recibo inauténtico o de otro alcance")
        if host_review is None or host_review({"review_scope":SCHEMA,"case_id":case,
            "taxpayer_id":tenant,"period":period,"native_reference":linked,"review":review,
            "evidence":e["evidence"],"citations":e["legal_citations"],"receipt_context":payload}) is not True:
            deny("D06","falta revisión independiente de procedencia, tasas y alcance")
    except GateError:
        raise
    except Exception as exc:
        raise GateError("TRIBUTARIO_ESQUEMA","revisión tributaria inválida") from exc
