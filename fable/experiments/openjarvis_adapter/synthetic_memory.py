"""Experimental encrypted SQLite memory for synthetic fixtures ONLY.

No institutional identity, KMS, audit sink, or authorization is implemented.
Caller must supply a 32-byte ephemeral TEST key; never use real case data.
"""
import os
import sqlite3
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

class SyntheticMemory:
    def __init__(self, path, *, test_key):
        if not isinstance(test_key, bytes) or len(test_key) != 32:
            raise ValueError("32-byte test key required; no implicit key storage")
        self._cipher = AESGCM(test_key)
        self.path = str(Path(path))
        self.db = sqlite3.connect(self.path)
        self.db.execute("""CREATE TABLE IF NOT EXISTS synthetic_memories (
            tenant TEXT NOT NULL, subject TEXT NOT NULL, memory_id TEXT NOT NULL,
            nonce BLOB NOT NULL, ciphertext BLOB NOT NULL,
            PRIMARY KEY(tenant, subject, memory_id))""")
        self.db.commit()

    @staticmethod
    def _validate(tenant, subject, memory_id):
        for item in (tenant, subject, memory_id):
            if (not isinstance(item, str) or not item.startswith("SYNTHETIC_")
                    or len(item) > 128 or len(item) <= len("SYNTHETIC_")):
                raise ValueError("synthetic identifiers only")

    @staticmethod
    def _aad(tenant, subject, memory_id):
        return "\\0".join((tenant, subject, memory_id)).encode("utf-8")

    def put(self, tenant, subject, memory_id, value):
        self._validate(tenant, subject, memory_id)
        if not isinstance(value, str) or not value.startswith("SYNTHETIC_DATA:") or len(value) > 4096:
            raise ValueError("synthetic payload only")
        nonce = os.urandom(12)
        ciphertext = self._cipher.encrypt(nonce, value.encode(), self._aad(tenant, subject, memory_id))
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO synthetic_memories VALUES (?, ?, ?, ?, ?)",
                            (tenant, subject, memory_id, nonce, ciphertext))

    def get(self, tenant, subject, memory_id):
        self._validate(tenant, subject, memory_id)
        row = self.db.execute(
            "SELECT nonce, ciphertext FROM synthetic_memories WHERE tenant=? AND subject=? AND memory_id=?",
            (tenant, subject, memory_id)).fetchone()
        if row is None:
            return None
        return self._cipher.decrypt(row[0], row[1], self._aad(tenant, subject, memory_id)).decode()

    def delete(self, tenant, subject, memory_id):
        self._validate(tenant, subject, memory_id)
        with self.db:
            return self.db.execute(
                "DELETE FROM synthetic_memories WHERE tenant=? AND subject=? AND memory_id=?",
                (tenant, subject, memory_id)).rowcount

    def close(self):
        self.db.close()
