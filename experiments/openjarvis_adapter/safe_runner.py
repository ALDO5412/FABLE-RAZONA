"""Non-executing boundary for future agent integration; no dynamic import or tool dispatch."""
from dataclasses import dataclass
from typing import Callable
from .boundary import (
    AuthenticatedPrincipal, BoundaryError, Request, ServerAuthorization, validate_request
)

@dataclass(frozen=True)
class Result:
    status: str
    case_id: str
    output: str

def preview_only(request: Request, *, principal: AuthenticatedPrincipal,
                 authorization: ServerAuthorization) -> Result:
    """Validate and return a constant. Never send case text to a model."""
    record = validate_request(request, principal=principal, authorization=authorization)
    return Result(status=record["status"], case_id=record["case_id"],
                  output="No inference performed; human review required.")

def run_openjarvis(*args, **kwargs):
    """Hard-disabled until authenticated runtime, sandbox and Human Gate are accredited."""
    raise BoundaryError("OpenJarvis runtime is disabled: VALIDATION_PENDING")
