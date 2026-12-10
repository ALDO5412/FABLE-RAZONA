import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from hashlib import sha256
from docling_probe import VERSION,score,verify_model_manifest
from docling_baseline import TABLE,SCAN


class TestDoclingAdmission(unittest.TestCase):
    def test_complete_geometry_reports_candidate_only(self):
        book=[(p,{(i,j):v for i,r in enumerate(rows) for j,v in enumerate(r)})
              for p,rows in enumerate((TABLE,SCAN),1)]
        r=score(book)
        self.assertEqual([x["exact_position_cells"] for x in r],[9,9])
        self.assertFalse(any(x["cell_claims_verified"] for x in r))

    def test_same_text_in_wrong_column_does_not_pass(self):
        m={(i,j):v for i,r in enumerate(TABLE) for j,v in enumerate(r)}
        m[1,1],m[1,2]=m[1,2],m[1,1]
        r=score([(1,m)])
        self.assertEqual([x["exact_position_cells"] for x in r],[7,0])

    def test_two_tables_on_same_page_require_review(self):
        with self.assertRaisesRegex(ValueError,"AMBIGUOUS"):
            score([(1,{}),(1,{})])

    def test_model_file_modified_or_added_fails(self):
        with TemporaryDirectory() as d:
            p=Path(d); a=p/"data";a.write_bytes(b"TEST only")
            dec={"version":VERSION,"files":{"data":sha256(a.read_bytes()).hexdigest()}}
            self.assertRegex(verify_model_manifest(p,dec),r"^[a-f0-9]{64}$")
            a.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError,"INTEGRITY"):
                verify_model_manifest(p,dec)
            b=p/"unlisted";b.write_bytes(b"other")
            with self.assertRaisesRegex(ValueError,"UNPINNED"):
                verify_model_manifest(p,dec)

    def test_symlink_even_if_hash_matches_is_denied(self):
        with TemporaryDirectory() as d:
            p=Path(d);a=p/"data";a.write_bytes(b"TEST only");(p/"link").symlink_to(a)
            h=sha256(a.read_bytes()).hexdigest()
            with self.assertRaisesRegex(ValueError,"LINK"):
                verify_model_manifest(p,{"version":VERSION,"files":{"data":h,"link":h}})
