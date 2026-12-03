"""Read-only institutional dependency preflight for OpenJarvis.

This module deliberately cannot enable institutional mode or execute agents.
Providers must be supplied by trusted server composition, never request data.
"""
from dataclasses import dataclass
from typing import Any

from .institutional_contracts import (
    InstitutionalIntegrationUnavailable,
    InstitutionalServices,
    require_institutional_services,
)


@dataclass(frozen=True)
class PreflightResult:
    identity_configured: bool
    acl_configured: bool
    kms_configured: bool
    worm_configured: bool
    institutional_attested: bool = False
    runtime_enabled: bool = False


def inspect_dependencies(services: InstitutionalServices | None) -> PreflightResult:
    """Inventory only. Callable methods are NOT proof of trusted integrations."""
    if services is None:
        return PreflightResult(False, False, False, False)
    checks = (
        ("identity", "verify_bearer"),
        ("acl", "can_access"),
        ("kms", "encrypt_data_key", "decrypt_data_key"),
        ("audit", "append_and_ack"),
    )
    flags = []
    for spec in checks:
        provider = getattr(services, spec[0], None)
        flags.append(provider is not None and all(
            callable(getattr(provider, method, None)) for method in spec[1:]
        ))
    return PreflightResult(*flags)


def connect_institutional_services(services: InstitutionalServices | None) -> Any:
    """Always fail closed pending external attestation and explicit authorization.

    An injected mock or environment variable cannot remove this barrier.
    """
    inspect_dependencies(services)
    return require_institutional_services(services, institutional_mode=True)
