"""Candidate JPL procedural gate; no independent memory or production authorization."""
from .core import GateError, canonical, sha256_bytes, verify_hmac

REQUIRED = ("competencia_material", "competencia_territorial", "legitimacion_activa",
            "legitimacion_pasiva", "prescripcion", "caducidad", "admisibilidad")
OFFICIAL_PROVIDER_CANDIDATES = ("www.bcn.cl", "www.pjud.cl", "www.sernac.cl", "www.cmfchile.cl")

def validate_policia(envelope, reviewer_key, host_review=None):
    """Require host-controlled independent review of the complete procedural assessment.
    This is a structural gate, not a legal deadline calculator or accreditation.
    """
    try:
        case = envelope["case_id"]
        if not isinstance(case, str) or not case.startswith("TEST-"):
            raise ValueError("synthetic cases only")
        output = envelope["output"]
        review = output["policia_review"]
        if set(review) != set(REQUIRED):
            raise ValueError("incomplete procedural coverage")
        citations = envelope["legal_citations"]
        if not citations:
            raise ValueError("official legal evidence required")
        ids = {c["citation_id"] for c in citations}
        for item in review.values():
            if item["status"] != "PASS" or not item["reason"].strip():
                raise ValueError("unresolved procedural issue")
            refs = item["citation_ids"]
            if not isinstance(refs, list) or not refs or not set(refs) <= ids:
                raise ValueError("unbound legal citations")
        receipt = envelope["policia_receipt"]
        payload = {"case_id": case, "output_sha256": sha256_bytes(canonical(output)),
                   "citations_sha256": sha256_bytes(canonical(citations)),
                   "reviewer_id": receipt["reviewer_id"]}
        if not payload["reviewer_id"] or payload["reviewer_id"] == envelope.get("author_id"):
            raise ValueError("independent reviewer required")
        if not reviewer_key or not verify_hmac(payload, receipt["signature"], reviewer_key):
            raise ValueError("invalid review signature")
        if host_review is None or host_review({"review_scope": "JPL_PROCEDURAL_ASSESSMENT",
                                               "output": output, "citations": citations}) is not True:
            raise ValueError("independent host review unavailable")
    except Exception as exc:
        raise GateError("POLICIA_PROCEDURAL", "procedural assessment denied") from exc
    return {"status": "PASS", "scope": "SYNTHETIC_CANDIDATE_ONLY"}
