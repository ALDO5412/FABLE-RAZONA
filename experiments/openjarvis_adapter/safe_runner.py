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

def run_experimental_synthetic(request: Request, *, principal: AuthenticatedPrincipal,
                               authorization: ServerAuthorization,
                               inference: Callable[[str], str],
                               enabled: bool = False) -> Result:
    """Isolated synthetic-only execution seam; never unlocks run_openjarvis.

    The caller must supply a trusted, sandboxed inference implementation.
    This function alone does not prove sandboxing or permit production use.
    """
    if not enabled:
        raise BoundaryError("experimental synthetic runner disabled by default")
    record = validate_request(request, principal=principal, authorization=authorization)
    if not request.content.startswith("SYNTHETIC_TEST:"):
        raise BoundaryError("synthetic marker required")
    if not callable(inference):
        raise BoundaryError("inference provider required")
    output = inference(request.content)
    if not isinstance(output, str) or len(output) > 2000:
        raise BoundaryError("invalid synthetic inference output")
    return Result(status="SYNTHETIC_EXPERIMENT_ONLY", case_id=record["case_id"],
                  output=output)
