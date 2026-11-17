"""Synthetic-only persistent memory prototype. NOT FOR INSTITUTIONAL DATA."""
import sqlite3
from pathlib import Path

class SyntheticMemory:
    def __init__(self, path):
        self.path = str(Path(path))
        self.db = sqlite3.connect(self.path)
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.execute("""CREATE TABLE IF NOT EXISTS synthetic_memories (
            tenant TEXT NOT NULL, subject TEXT NOT NULL, memory_id TEXT NOT NULL,
            value TEXT NOT NULL, PRIMARY KEY(tenant, subject, memory_id))""")
        self.db.commit()

    @staticmethod
    def _validate(tenant, subject, memory_id):
        for item in (tenant, subject, memory_id):
            if not isinstance(item, str) or not item.startswith("SYNTHETIC_") or len(item) > 128:
                raise ValueError("synthetic identifiers only")

    def put(self, tenant, subject, memory_id, value):
        self._validate(tenant, subject, memory_id)
        if not isinstance(value, str) or not value.startswith("SYNTHETIC_DATA:") or len(value) > 4096:
            raise ValueError("synthetic payload only")
        with self.db:
            self.db.execute("INSERT OR REPLACE INTO synthetic_memories VALUES (?, ?, ?, ?)",
                            (tenant, subject, memory_id, value))

    def get(self, tenant, subject, memory_id):
        self._validate(tenant, subject, memory_id)
        row = self.db.execute(
            "SELECT value FROM synthetic_memories WHERE tenant=? AND subject=? AND memory_id=?",
            (tenant, subject, memory_id)).fetchone()
        return row[0] if row else None

    def delete(self, tenant, subject, memory_id):
        self._validate(tenant, subject, memory_id)
        with self.db:
            return self.db.execute(
                "DELETE FROM synthetic_memories WHERE tenant=? AND subject=? AND memory_id=?",
                (tenant, subject, memory_id)).rowcount

    def close(self):
        self.db.close()
