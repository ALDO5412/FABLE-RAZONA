import unittest
from hashlib import sha256
from fable_runtime.pjud_evidence import check_document_integrity

class TestPjudEvidence(unittest.TestCase):
    def test_integrity(self):
        data = b"synthetic document"
        digest = sha256(data).hexdigest()
        self.assertTrue(check_document_integrity("https://juris.pjud.cl/test", data, digest))
        for url in ("http://juris.pjud.cl/test", "https://juris.pjud.cl.evil.example/test",
                    "https://user@juris.pjud.cl/test", "https://juris.pjud.cl:444/test",
                    "https://juris.pjud.cl/test#fragment"):
            with self.subTest(url=url):
                self.assertFalse(check_document_integrity(url, data, digest))
        self.assertFalse(check_document_integrity("https://juris.pjud.cl/test", b"altered", digest))
        self.assertFalse(check_document_integrity("https://juris.pjud.cl/test", b"", sha256(b"").hexdigest()))

if __name__ == "__main__":
    unittest.main()
