"""Fail-closed experimental authorization gateway; no endpoint, model or runner enabled.

Production wiring requires an institutional identity verifier and server-owned ACL.
Never construct these adapters from user input.
"""
from dataclasses import dataclass
from typing import Protocol
from .boundary import Request, AuthenticatedPrincipal, ServerAuthorization, BoundaryError, validate_request

class InstitutionalTokenVerifier(Protocol):
    def verify(self, token: str) -> str:
        """Validate issuer, audience, signature, expiry and revocation; return subject or raise."""
        ...

@dataclass(frozen=True)
class VerifiedContext:
    principal: AuthenticatedPrincipal
    case_id: str

def authorize_synthetic_request(
    bearer_header: str | None, request: Request, *,
    verifier: InstitutionalTokenVerifier,
    authorization: ServerAuthorization,
) -> VerifiedContext:
    """Only trusted server-side middleware may call this function."""
    if not isinstance(bearer_header, str) or not bearer_header.startswith("Bearer "):
        raise BoundaryError("missing bearer token")
    token = bearer_header[7:]
    if not token or token.strip() != token or any(ch.isspace() for ch in token):
        raise BoundaryError("malformed bearer token")
    try:
        subject = verifier.verify(token)
    except Exception as exc:
        raise BoundaryError("token validation failed") from exc
    if not isinstance(subject, str) or not subject.strip() or subject != subject.strip() or any(ch.isspace() for ch in subject):
        raise BoundaryError("invalid authenticated subject")
    principal = AuthenticatedPrincipal(subject=subject, authenticated=True)
    validate_request(request, principal=principal, authorization=authorization)
    return VerifiedContext(principal=principal, case_id=request.case_id)
