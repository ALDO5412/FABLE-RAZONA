"""Experimental encrypted synthetic memory only. Not a production adapter.

Caller MUST obtain VerifiedContext from server_gate with trusted institutional
adapters before use. This module deliberately exposes no network endpoint.
"""
import sqlite3
from pathlib import Path
from .envelope_crypto import CipherEnvelope, encrypt, decrypt
from .server_gate import VerifiedContext

class SyntheticMemoryStore:
    def __init__(self, path: str, *, kms):
        self.path = Path(path)
        self.kms = kms
        with sqlite3.connect(self.path) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS synthetic_memory (
                case_id TEXT NOT NULL, item_id TEXT NOT NULL,
                key_id TEXT NOT NULL, wrapped_key BLOB NOT NULL,
                nonce BLOB NOT NULL, ciphertext BLOB NOT NULL,
                PRIMARY KEY(case_id,item_id))""")

    @staticmethod
    def _context(ctx: VerifiedContext, item_id: str) -> bytes:
        if not isinstance(ctx, VerifiedContext) or not ctx.principal.authenticated:
            raise PermissionError("verified server context required")
        if not ctx.case_id or not item_id or not ctx.principal.subject:
            raise ValueError("case, item and subject required")
        if not ctx.case_id.startswith("synthetic-"):
            raise PermissionError("synthetic fixtures only")
        # Subject binding prevents replay across different authenticated principals.
        return ("fable-openjarvis-synthetic-v1\x00" + ctx.principal.subject +
                "\x00" + ctx.case_id + "\x00" + item_id).encode("utf-8")

    def put(self, ctx: VerifiedContext, item_id: str, value: bytes):
        aad = self._context(ctx, item_id)
        if not isinstance(value, bytes) or not value:
            raise ValueError("nonempty bytes required")
        env = encrypt(value, kms=self.kms, context=aad)
        with sqlite3.connect(self.path) as db:
            db.execute("INSERT OR REPLACE INTO synthetic_memory VALUES (?,?,?,?,?,?)",
                       (ctx.case_id, item_id, env.key_id, env.wrapped_key, env.nonce, env.ciphertext))

    def get(self, ctx: VerifiedContext, item_id: str) -> bytes | None:
        aad = self._context(ctx, item_id)
        with sqlite3.connect(self.path) as db:
            row = db.execute("SELECT key_id,wrapped_key,nonce,ciphertext FROM synthetic_memory WHERE case_id=? AND item_id=?",
                             (ctx.case_id, item_id)).fetchone()
        if row is None:
            return None
        return decrypt(CipherEnvelope(*row), kms=self.kms, context=aad)
