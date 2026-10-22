"""Pure contract helpers for a future Google Docs adapter. No network I/O."""
from .core import GateError, require_sha

def docs_write_control(native_revision: str) -> dict:
    if not isinstance(native_revision,str) or not native_revision.strip(): raise GateError("CONCURRENCY","native revision required")
    return {"requiredRevisionId": native_revision}

def validate_docs_receipt(r: dict) -> None:
    for k in ("file_id","case_id","native_revision_pre","native_revision_post","snapshot_sha256","operation_id"):
        if not r.get(k): raise GateError("PERSISTENCE",f"Google Docs receipt missing {k}")
    require_sha(r["snapshot_sha256"],"PERSISTENCE")
    if r["native_revision_pre"]==r["native_revision_post"]: raise GateError("PERSISTENCE","native revision did not advance")

