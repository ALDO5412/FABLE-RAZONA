"""Institutional dependency contracts: deliberately fail closed, no production wiring.

These protocols are integration points, NOT institutional accreditation.
"""
from dataclasses import dataclass
from typing import Protocol


class InstitutionalIntegrationUnavailable(PermissionError):
    pass


class InstitutionalIdentityProvider(Protocol):
    def verify_bearer(self, bearer: str) -> str: ...


class InstitutionalCaseACL(Protocol):
    def can_access(self, subject: str, case_id: str) -> bool: ...


class InstitutionalKMS(Protocol):
    def encrypt_data_key(self, plaintext_key: bytes, *, context: bytes) -> tuple[str, bytes]: ...
    def decrypt_data_key(self, key_id: str, wrapped_key: bytes, *, context: bytes) -> bytes: ...


class InstitutionalWORM(Protocol):
    def append_and_ack(self, event: object) -> str: ...


@dataclass(frozen=True)
class InstitutionalServices:
    identity: InstitutionalIdentityProvider
    acl: InstitutionalCaseACL
    kms: InstitutionalKMS
    audit: InstitutionalWORM


def require_institutional_services(services: InstitutionalServices | None, *,
                                   institutional_mode: bool = False) -> InstitutionalServices:
    """Never accept synthetic substitutes as institutional proof or enable execution."""
    if not institutional_mode:
        raise InstitutionalIntegrationUnavailable("institutional mode disabled")
    if services is None:
        raise InstitutionalIntegrationUnavailable("institutional services not configured")
    # No trusted provider attestation exists yet; even injected mocks cannot unlock.
    raise InstitutionalIntegrationUnavailable("institutional provider attestation pending")
