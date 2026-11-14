"""SQLite-backed synthetic-case ACL. Server-controlled DB, no user-provided permissions."""
import sqlite3
from pathlib import Path
from .boundary import BoundaryError

class SQLiteServerACL:
    def __init__(self, db_path: str):
        self._path = Path(db_path)
        if str(db_path) == ":memory:":
            raise ValueError("use a server-owned persistent path")
    def _connect(self):
        return sqlite3.connect(self._path.as_posix(), timeout=5)
    def is_synthetic_case(self, case_id: str) -> bool:
        try:
            with self._connect() as db:
                row = db.execute(
                    "SELECT 1 FROM cases WHERE case_id=? AND synthetic=1 AND enabled=1",
                    (case_id,)).fetchone()
                return row is not None
        except (sqlite3.Error, OSError):
            return False
    def can_read_case(self, subject: str, case_id: str) -> bool:
        try:
            with self._connect() as db:
                row = db.execute(
                    "SELECT 1 FROM grants JOIN cases USING(case_id) "
                    "WHERE grants.subject=? AND grants.case_id=? AND grants.can_read=1 "
                    "AND cases.synthetic=1 AND cases.enabled=1",
                    (subject, case_id)).fetchone()
                return row is not None
        except (sqlite3.Error, OSError):
            return False

def initialize_synthetic_schema(db_path: str) -> None:
    """Explicit administrative setup; never exposed to requests or agents."""
    with sqlite3.connect(db_path) as db:
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript("""
            CREATE TABLE IF NOT EXISTS cases (
                case_id TEXT PRIMARY KEY,
                synthetic INTEGER NOT NULL CHECK(synthetic IN (0,1)),
                enabled INTEGER NOT NULL CHECK(enabled IN (0,1))
            );
            CREATE TABLE IF NOT EXISTS grants (
                subject TEXT NOT NULL,
                case_id TEXT NOT NULL REFERENCES cases(case_id),
                can_read INTEGER NOT NULL CHECK(can_read IN (0,1)),
                PRIMARY KEY(subject,case_id)
            );
        """)
