"""Synthetic-only external WORM preflight gate; never enables institutional mode.

A receipt verifier must be independently injected. A string alone is not proof
of durability, immutability or institutional attestation.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
import json
from typing import Callable, Protocol
from uuid import uuid4


class WormGateUnavailable(PermissionError):
    """Fail closed when pre-authorization evidence cannot be verified."""


@dataclass(frozen=True)
class WormIntent:
    event_id: str
    trace_id: str
    actor_id: str
    resource_id: str
    occurred_at: str
    outcome: str
    operation: str
    event_sha256: str


class ExternalWormSink(Protocol):
    def append_and_ack(self, event: WormIntent) -> object: ...


class ReceiptVerifier(Protocol):
    def verify(self, receipt: object, event: WormIntent) -> bool: ...


def make_intent(*, trace_id: str, actor_id: str, resource_id: str,
                operation: str) -> WormIntent:
    if not all(isinstance(v, str) and v.strip() for v in
               (trace_id, actor_id, resource_id, operation)):
        raise WormGateUnavailable("missing WORM audit context")
    if not resource_id.startswith("synthetic-"):
        raise WormGateUnavailable("institutional resource denied")
    fields = dict(event_id=str(uuid4()), trace_id=trace_id, actor_id=actor_id,
                  resource_id=resource_id,
                  occurred_at=datetime.now(timezone.utc).isoformat(),
                  outcome="INTENT", operation=operation)
    digest = sha256(json.dumps(fields, sort_keys=True,
                               separators=(",", ":")).encode("utf-8")).hexdigest()
    return WormIntent(**fields, event_sha256=digest)


def authorize_synthetic_operation(*, trace_id: str, actor_id: str,
                                  resource_id: str, operation: str,
                                  sink: ExternalWormSink,
                                  verifier: ReceiptVerifier,
                                  action: Callable[[], object]) -> object:
    """Execute only after externally acknowledged and independently verified intent.

    This is NOT a distributed transaction. The downstream action may fail after
    preflight; completion/failure reconciliation is still required.
    """
    event = make_intent(trace_id=trace_id, actor_id=actor_id,
                        resource_id=resource_id, operation=operation)
    if sink is None or verifier is None or not callable(action):
        raise WormGateUnavailable("WORM dependencies unavailable")
    try:
        receipt = sink.append_and_ack(event)
        if not receipt or verifier.verify(receipt, event) is not True:
            raise WormGateUnavailable("unverified durable WORM receipt")
    except Exception as exc:
        raise WormGateUnavailable("WORM preflight failed; operation denied") from exc
    return action()
