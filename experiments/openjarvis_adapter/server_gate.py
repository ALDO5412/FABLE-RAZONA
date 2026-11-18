"""Fail-closed experimental authorization gateway; no endpoint, model or runner enabled.

Trusted server composition supplies the verifier, ACL and route registry.
No client-provided permissions or route templates are accepted.
"""
from dataclasses import dataclass
from typing import Protocol

from .boundary import Request, AuthenticatedPrincipal, ServerAuthorization, BoundaryError, validate_request
from .route_policy import RoutePolicyRegistry, RoutePolicyError


class InstitutionalTokenVerifier(Protocol):
    def verify(self, token: str) -> str:
        """Validate issuer, audience, signature, expiry and revocation."""
        ...


@dataclass(frozen=True)
class VerifiedContext:
    principal: AuthenticatedPrincipal
    case_id: str


@dataclass(frozen=True)
class RoutedVerifiedContext:
    verified: VerifiedContext
    operation: str


def authorize_synthetic_request(
    bearer_header: str | None, request: Request, *,
    verifier: InstitutionalTokenVerifier,
    authorization: ServerAuthorization,
) -> VerifiedContext:
    """Internal synthetic case boundary; never expose directly as an HTTP handler."""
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


def authorize_routed_synthetic_request(
    bearer_header: str | None,
    request: Request,
    *,
    method: str,
    server_route_template: str,
    policies: RoutePolicyRegistry,
    verifier: InstitutionalTokenVerifier,
    authorization: ServerAuthorization,
) -> RoutedVerifiedContext:
    """HTTP integration boundary: route allowlist AND identity AND resource ACL.

    The route template MUST be resolved from the server router, not request data.
    No HTTP route is mounted by this function. Caller must validate complete
    inventory at application startup before accepting any requests.
    """
    try:
        policy = policies.require(method, server_route_template)
    except RoutePolicyError as exc:
        raise BoundaryError("route access denied") from exc
    verified = authorize_synthetic_request(
        bearer_header, request, verifier=verifier, authorization=authorization,
    )
    return RoutedVerifiedContext(verified=verified, operation=policy.operation)
