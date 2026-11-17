"""Envelope encryption using AES-256-GCM and an external KMS adapter.

No hardcoded keys, local key persistence, environment-sourced keys or implicit fallback.
Not wired to production. KMS adapter must be backed by approved institutional service.
"""
import os
from dataclasses import dataclass
from typing import Protocol

class KeyManagementService(Protocol):
    def encrypt_data_key(self, plaintext_key: bytes, *, context: bytes) -> tuple[str, bytes]: ...
    def decrypt_data_key(self, key_id: str, wrapped_key: bytes, *, context: bytes) -> bytes: ...

@dataclass(frozen=True)
class CipherEnvelope:
    key_id: str
    wrapped_key: bytes
    nonce: bytes
    ciphertext: bytes

def encrypt(plaintext: bytes, *, kms: KeyManagementService, context: bytes) -> CipherEnvelope:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if not plaintext or not context:
        raise ValueError("plaintext and authenticated context required")
    data_key = AESGCM.generate_key(bit_length=256)
    key_id, wrapped = kms.encrypt_data_key(data_key, context=context)
    if not key_id or not wrapped:
        raise ValueError("KMS did not return valid wrapped key")
    nonce = os.urandom(12)
    return CipherEnvelope(key_id, wrapped, nonce, AESGCM(data_key).encrypt(nonce, plaintext, context))

def decrypt(envelope: CipherEnvelope, *, kms: KeyManagementService, context: bytes) -> bytes:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    if not context or not envelope.key_id or not envelope.wrapped_key:
        raise ValueError("invalid envelope or context")
    data_key = kms.decrypt_data_key(envelope.key_id, envelope.wrapped_key, context=context)
    if len(data_key) != 32:
        raise ValueError("invalid KMS data key")
    return AESGCM(data_key).decrypt(envelope.nonce, envelope.ciphertext, context)
