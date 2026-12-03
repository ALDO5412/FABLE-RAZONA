"""Experimental server-side authorization boundary. No OpenJarvis execution."""
from dataclasses import dataclass
from typing import Mapping, Protocol

class BoundaryError(PermissionError):
    pass

@dataclass(frozen=True)
class Request:
    case_id: str
    content: str
    tool_name: str = "none"
    network_enabled: bool = False
    streaming_enabled: bool = False
    host_shell_enabled: bool = False

@dataclass(frozen=True)
class AuthenticatedPrincipal:
    """Must be constructed by trusted server authentication middleware, never request JSON."""
    subject: str
    authenticated: bool

class ServerAuthorization(Protocol):
    """Trusted server-owned database/ACL adapter, not request-provided policy."""
    def is_synthetic_case(self, case_id: str) -> bool: ...
    def can_read_case(self, subject: str, case_id: str) -> bool: ...

def validate_request(
    request: Request,
    *,
    principal: AuthenticatedPrincipal,
    authorization: ServerAuthorization,
) -> Mapping[str, str]:
    """Fail closed; server must supply principal and authorization independently."""
    if not principal.authenticated or not principal.subject:
        raise BoundaryError("authentication required")
    if not request.case_id or not authorization.is_synthetic_case(request.case_id):
        raise BoundaryError("only server-registered synthetic cases permitted")
    if not authorization.can_read_case(principal.subject, request.case_id):
        raise BoundaryError("case access denied")
    if (request.tool_name != "none" or request.network_enabled
            or request.streaming_enabled or request.host_shell_enabled):
        raise BoundaryError("tools, network, streaming and host shell disabled")
    if not request.content or len(request.content) > 2000:
        raise BoundaryError("invalid synthetic input")
    return {"case_id": request.case_id, "actor_id": principal.subject, "status": "VALIDATED_ONLY"}
