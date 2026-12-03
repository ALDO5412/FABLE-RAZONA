import sqlite3
import tempfile
import unittest
from pathlib import Path
from experiments.openjarvis_adapter.boundary import AuthenticatedPrincipal, Request, BoundaryError
from experiments.openjarvis_adapter.server_acl import SQLiteServerACL, initialize_synthetic_schema
from experiments.openjarvis_adapter.safe_runner import preview_only, run_openjarvis

class ServerACLTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.db = str(Path(self.temp.name) / "acl.sqlite3")
        initialize_synthetic_schema(self.db)
        with sqlite3.connect(self.db) as con:
            con.execute("INSERT INTO cases VALUES('SYN-001',1,1)")
            con.execute("INSERT INTO cases VALUES('REAL-001',0,1)")
            con.execute("INSERT INTO cases VALUES('SYN-OFF',1,0)")
            con.execute("INSERT INTO grants VALUES('tester','SYN-001',1)")
            con.execute("INSERT INTO grants VALUES('tester','REAL-001',1)")
            con.execute("INSERT INTO grants VALUES('tester','SYN-OFF',1)")
        self.acl = SQLiteServerACL(self.db)
    def check(self, case="SYN-001", subject="tester"):
        return preview_only(Request(case,"synthetic payload"),
                            principal=AuthenticatedPrincipal(subject,True), authorization=self.acl)
    def test_allowed_preview(self):
        self.assertEqual(self.check().status,"VALIDATED_ONLY")
    def test_no_model_output(self):
        self.assertNotIn("synthetic payload",self.check().output)
    def test_real_case_denied_even_if_granted(self):
        with self.assertRaises(BoundaryError): self.check("REAL-001")
    def test_disabled_case_denied(self):
        with self.assertRaises(BoundaryError): self.check("SYN-OFF")
    def test_ungranted_actor_denied(self):
        with self.assertRaises(BoundaryError): self.check(subject="attacker")
    def test_missing_db_denied(self):
        acl=SQLiteServerACL(self.db+".missing")
        self.assertFalse(acl.can_read_case("tester","SYN-001"))
    def test_sql_injection_denied(self):
        with self.assertRaises(BoundaryError): self.check("SYN-001' OR 1=1 --")
    def test_runtime_disabled(self):
        with self.assertRaises(BoundaryError): run_openjarvis()
if __name__=="__main__": unittest.main()
