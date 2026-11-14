"""Fail-closed, synthetic-only adapter contract. No OpenJarvis imports or external calls."""
from dataclasses import dataclass
from typing import Mapping

class BoundaryError(PermissionError):
    pass

@dataclass(frozen=True)
class Request:
    case_id: str
    actor_id: str
    content: str
    synthetic: bool
    approved_case_ids: frozenset[str]
    tool_name: str = "none"
    network_enabled: bool = False
    streaming_enabled: bool = False
    host_shell_enabled: bool = False


def validate_request(request: Request) -> Mapping[str, str]:
    """Reject by default; only a synthetic, non-executing request may pass."""
    if not request.synthetic:
        raise BoundaryError("real cases are prohibited")
    if not request.case_id or not request.actor_id:
        raise BoundaryError("case and actor are mandatory")
    if request.case_id not in request.approved_case_ids:
        raise BoundaryError("case access denied")
    if request.tool_name != "none" or request.network_enabled or request.streaming_enabled or request.host_shell_enabled:
        raise BoundaryError("tools, network, streaming and host shell are disabled")
    if not request.content or len(request.content) > 2000:
        raise BoundaryError("invalid synthetic input")
    return {"case_id": request.case_id, "actor_id": request.actor_id, "status": "VALIDATED_ONLY"}
