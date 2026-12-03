"""Offline evidence inventory for institutional accreditation, not an approval engine.

This module never unlocks institutional mode. It only identifies missing evidence.
"""
from dataclasses import dataclass
from typing import Mapping

REQUIRED = {
    "P0-1": ("approved_identity_provider", "issuer_audience_revocation_tests",
             "server_owned_acl_denial_tests", "independent_identity_review"),
    "P0-2": ("approved_kms_provider", "key_policy_and_rotation",
             "real_kms_denial_tests", "plaintext_persistence_review"),
    "P0-3": ("approved_external_worm", "provider_receipt_verification",
             "immutability_and_outage_tests", "outcome_reconciliation"),
    "P0-4": ("approved_integration_contracts", "network_filesystem_isolation",
             "real_provider_e2e_tests", "independent_security_review"),
    "HUMAN": ("authorized_owner_signoff", "senior_security_signoff",
              "separate_operational_authorization"),
}


@dataclass(frozen=True)
class EvidenceFinding:
    control: str
    missing: tuple[str, ...]
    status: str


def assess_evidence_inventory(evidence: Mapping[str, object] | None) -> tuple[EvidenceFinding, ...]:
    """Never treat a user-provided assertion as verified accreditation.

    Even a fully populated inventory is only SUBMITTED_FOR_INDEPENDENT_REVIEW.
    Evidence must be verified out of band by authorized institutional reviewers.
    """
    if evidence is None:
        evidence = {}
    if not isinstance(evidence, Mapping):
        raise TypeError("evidence inventory must be a mapping")
    findings = []
    for control, required in REQUIRED.items():
        submitted = evidence.get(control, {})
        if not isinstance(submitted, Mapping):
            submitted = {}
        missing = tuple(key for key in required
                        if not isinstance(submitted.get(key), str)
                        or not submitted[key].strip())
        findings.append(EvidenceFinding(
            control=control,
            missing=missing,
            status="BLOCKED_MISSING_EVIDENCE" if missing else "SUBMITTED_FOR_INDEPENDENT_REVIEW"))
    return tuple(findings)


def authorize_institutional_execution(*args, **kwargs):
    """Explicitly unavailable regardless of submitted evidence."""
    raise PermissionError("institutional accreditation and Human Gate unavailable")
