"""Immutable audit sink contract; requires independent write-only service.

A local file or in-process list is NOT an acceptable production implementation.
"""
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Protocol
from uuid import uuid4
import time

@dataclass(frozen=True)
class AuditEvent:
    event_id: str
    trace_id: str
    actor_id: str
    synthetic_case_id: str
    occurred_at: str
    outcome: str
    duration_ms: int

class AppendOnlyAuditSink(Protocol):
    def append_and_ack(self, event: AuditEvent) -> str:
        """Send to external immutable sink; return durable receipt, or raise."""
        ...

def audited_synthetic_call(*, trace_id: str, actor_id: str, case_id: str,
                           action, sink: AppendOnlyAuditSink):
    if not trace_id or not actor_id or not case_id.startswith("synthetic-"):
        raise PermissionError("invalid audit context")
    start = time.monotonic()
    outcome = "DENIED"
    try:
        result = action()
        outcome = "SUCCESS"
        return result
    except Exception:
        outcome = "ERROR"
        raise
    finally:
        event = AuditEvent(
            event_id=str(uuid4()), trace_id=trace_id, actor_id=actor_id,
            synthetic_case_id=case_id,
            occurred_at=datetime.now(timezone.utc).isoformat(),
            outcome=outcome,
            duration_ms=max(0, round((time.monotonic()-start)*1000)))
        receipt = sink.append_and_ack(event)
        if not isinstance(receipt, str) or not receipt:
            raise RuntimeError("durable audit acknowledgement required")
