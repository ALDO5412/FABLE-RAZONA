"""Offline SQLite backup/restore and transactional migration failure test."""
import sqlite3, pathlib, tempfile
with tempfile.TemporaryDirectory() as d:
    c=sqlite3.connect(d+'/source.db')
    for p in sorted(pathlib.Path('migrations').glob('*.sql')): c.executescript(p.read_text())
    c.execute("INSERT INTO cases(case_id) VALUES('TEST-RECOVERY-001')");c.commit()
    b=sqlite3.connect(d+'/backup.db');c.backup(b);b.close()
    try: c.executescript('BEGIN; CREATE TABLE failed_migration(x); INVALID SQL; COMMIT;')
    except sqlite3.DatabaseError: c.rollback()
    assert c.execute("SELECT name FROM sqlite_master WHERE name='failed_migration'").fetchone() is None
    c.close()
    restored=sqlite3.connect(d+'/restored.db');b=sqlite3.connect(d+'/backup.db');b.backup(restored)
    assert restored.execute('PRAGMA integrity_check').fetchone()[0]=='ok'
    assert restored.execute('PRAGMA foreign_key_check').fetchall()==[]
    assert restored.execute('SELECT case_id FROM cases').fetchone()[0]=='TEST-RECOVERY-001'
    assert restored.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='trigger'").fetchone()[0]==12
    print('PASS: backup/restore, integrity, foreign keys, 12 triggers, failed migration rollback')
