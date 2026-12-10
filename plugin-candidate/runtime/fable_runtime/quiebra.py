"""Canonical insolvency assessment contract. No alternative engine or storage."""
import re
from .core import GateError, canonical, sha256_bytes, verify_hmac

MODULES = {"Q01":"admisibilidad","Q02":"clasificacion_deudor","Q03":"acreedores","Q04":"obligaciones","Q05":"capacidad_financiera","Q06":"patrimonio","Q07":"renegociacion","Q08":"liquidacion_voluntaria","Q09":"liquidacion_forzosa","Q10":"reorganizacion","Q11":"defensa_ejecutiva","Q12":"prescripcion","Q13":"prelacion","Q14":"revocacion","Q15":"extincion","Q16":"controversias_bancarias","Q17":"efectos_tributarios_laborales","Q18":"estrategia_integral"}
STATUSES = frozenset(("SUPPORTED", "NOT_APPLICABLE", "UNRESOLVED"))

def validate_quiebra(envelope, reviewer_key, host_review=None):
    """Validate coverage and evidence binding; substantive assessment remains with the host."""
    try:
        case = envelope["case_id"]
        if not isinstance(case, str) or not re.fullmatch(r"TEST-[A-Z0-9_-]{4,60}", case):
            raise ValueError("synthetic candidate only")
        if envelope.get("module") != "FABLE_QUIEBRA":
            raise ValueError("module mismatch")
        out = envelope["output"]
        review = out["quiebra_review"]
        if not isinstance(review, dict) or set(review) != set(MODULES):
            raise ValueError("incomplete coverage")
        citations = envelope["legal_citations"]
        evidence = envelope.get("evidence", [])
        citation_ids = {c["citation_id"] for c in citations}
        evidence_ids = {e["evidence_id"] for e in evidence if e["case_id"] == case}
        if not citation_ids or len(citation_ids) != len(citations):
            raise ValueError("legal citations required and unique")
        for item in review.values():
            if not isinstance(item, dict) or set(item) != {"status","reason","citation_ids","evidence_ids"}:
                raise ValueError("invalid item")
            if item["status"] not in STATUSES or not isinstance(item["reason"],str) or not item["reason"].strip():
                raise ValueError("invalid assessment")
            for key, allowed in (("citation_ids",citation_ids),("evidence_ids",evidence_ids)):
                refs = item[key]
                if not isinstance(refs,list) or any(not isinstance(x,str) for x in refs) or len(set(refs)) != len(refs) or not set(refs) <= allowed:
                    raise ValueError("unbound references")
            if item["status"] != "UNRESOLVED" and (not item["citation_ids"] or not item["evidence_ids"]):
                raise ValueError("unsupported determination")
            if item["status"] == "UNRESOLVED" and envelope.get("final"):
                raise ValueError("unresolved final assessment")
        if not isinstance(reviewer_key,bytes) or len(reviewer_key)<32 or not callable(host_review):
            raise ValueError("trusted independent reviewer unavailable")
        receipt = envelope["quiebra_receipt"]
        reviewer = receipt["reviewer_id"]
        author = envelope.get("author_id")
        if not isinstance(reviewer,str) or not reviewer.strip() or not isinstance(author,str) or not author.strip() or author == reviewer:
            raise ValueError("independent reviewer required")
        payload = {"scope":"QUIEBRA_V1","case_id":case,"module":envelope["module"],
                   "action_type":envelope["action_type"],"final":bool(envelope.get("final")),
                   "output_sha256":sha256_bytes(canonical(out)),
                   "citations_sha256":sha256_bytes(canonical(citations)),
                   "evidence_sha256":sha256_bytes(canonical(evidence)),"reviewer_id":reviewer}
        if not verify_hmac(payload,receipt["signature"],reviewer_key):
            raise ValueError("receipt mismatch")
        if host_review({"review_scope":"QUIEBRA_V1","binding":payload,"output":out,
                        "citations":citations,"evidence":evidence}) is not True:
            raise ValueError("independent substantive review denied")
    except Exception as exc:
        raise GateError("QUIEBRA_ASSESSMENT","insolvency assessment denied") from exc
    return {"status":"PASS","scope":"SYNTHETIC_CANDIDATE_ONLY"}
