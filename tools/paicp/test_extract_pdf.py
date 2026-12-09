"""Synthetic mixed-page source, exercised with real Poppler and Tesseract."""

from io import BytesIO
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from extract_pdf import ExtractionError, extract, fingerprint, one_page, snapshot
from extract_pdf import run as real_run


FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
CLI = Path(__file__).with_name("extract_pdf.py")


def image_page(pdf, text, angle=0):
    image = Image.new("RGB", (1300, 750), "white")
    draw = ImageDraw.Draw(image)
    if text:
        draw.multiline_text((100, 125), text, font=ImageFont.truetype(FONT, 62),
                            fill="black", spacing=30)
    else:
        draw.rectangle((280, 240, 940, 600), fill="#3377aa")
        draw.ellipse((500, 350, 750, 580), fill="#557733")
    if angle:
        image = image.rotate(angle, expand=True)
    buffer = BytesIO()
    image.save(buffer, "PNG")
    buffer.seek(0)
    if angle:
        pdf.drawImage(ImageReader(buffer), 130, 100, 350, 607)
    else:
        pdf.drawImage(ImageReader(buffer), 45, 230, 510, 294)
    pdf.showPage()


def create_fixture(path):
    pdf = canvas.Canvas(str(path), pagesize=(612, 792), invariant=1)
    pdf.drawString(90, 690, "Foja 12")
    pdf.drawString(90, 660, "Acta nativa. Documento de prueba.")
    pdf.showPage()
    image_page(pdf, "Foja 12 v\nFACTURA 3817\nTOTAL 24200 CLP", 90)
    image_page(pdf, None)
    image_page(pdf, "Foja 13\nANEXO 7726\nTOTAL 14400 CLP")
    pdf.save()


class MixedPdfTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.folder = Path(cls.tmp.name)
        cls.pdf = cls.folder / "mixed.pdf"
        create_fixture(cls.pdf)
        cls.digest = fingerprint(cls.pdf)
        cls.report = extract(cls.pdf, lang="eng", count=4)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_denominator_counts_original_even_for_subset(self):
        report = extract(self.pdf, lang="eng", count=1)
        self.assertEqual(report["expectedPhysicalPages"], 4)
        self.assertEqual([p["ordinal"] for p in report["pages"]], [1])

    def test_native_text_is_not_taken_from_ocr_sidecar(self):
        first = self.report["pages"][0]
        self.assertEqual(first["status"], "NATIVE_CANDIDATE")
        self.assertEqual(first["printedFolioCandidate"], "12")
        self.assertRegex(first["textSha256"], r"^[a-f0-9]{64}$")

    def test_rotated_scan_recovers_invoice_number_and_amount_as_candidates(self):
        with tempfile.TemporaryDirectory() as temp:
            row, raw = one_page(self.pdf, Path(temp), 2, "eng", 15)
        self.assertEqual(row["status"], "OCR_CANDIDATE")
        self.assertIn(row["ocrRotation"], (90, 270))
        self.assertEqual(row["printedFolioCandidate"], "12 v")
        self.assertIn("FACTURA 3817", raw)
        self.assertIn("TOTAL 24200 CLP", raw)
        self.assertTrue(row["reviewRequired"])

    def test_unfoliated_visual_page_is_not_dropped(self):
        third = self.report["pages"][2]
        self.assertEqual(third["status"], "VISUAL_REVIEW_REQUIRED")
        self.assertEqual(third["ordinal"], 3)
        self.assertIsNone(third["printedFolioCandidate"])
        self.assertRegex(third["renderSha256"], r"^[a-f0-9]{64}$")

    def test_forced_real_subprocess_timeout_and_retry(self):
        def timed(tool, args, work, timeout):
            return real_run(tool, args, work, 0.000001 if tool == "tesseract" else timeout)

        with patch("extract_pdf.run", side_effect=timed):
            failed = extract(self.pdf, lang="eng", start=4, count=1,
                             expected_sha256=self.digest)
        self.assertEqual(failed["expectedPhysicalPages"], 4)
        self.assertEqual(len(failed["pages"]), 1)
        self.assertEqual(failed["pages"][0]["ordinal"], 4)
        self.assertEqual(failed["pages"][0]["status"], "EXTRACTION_PENDING")
        self.assertEqual(failed["pages"][0]["errorCode"], "TESSERACT_TIMEOUT")
        retry = extract(self.pdf, lang="eng", start=4, count=1, expected_sha256=self.digest)
        self.assertEqual(retry["pages"][0], self.report["pages"][3])
        self.assertEqual(retry["sourceSha256"], self.digest)
        self.assertEqual(retry["pages"][0]["printedFolioCandidate"], "13")
        self.assertEqual(retry["pages"][0]["renderSha256"], failed["pages"][0]["renderSha256"])

    def test_original_file_is_unchanged(self):
        with tempfile.TemporaryDirectory() as temp:
            original = Path(temp) / "fixture.pdf"
            original.write_bytes(self.pdf.read_bytes())
            original.chmod(0o400)
            before = original.stat()
            extract(original, lang="eng", count=1)
            self.assertEqual(fingerprint(original), self.digest)
            self.assertEqual(original.stat().st_mtime_ns, before.st_mtime_ns)
            self.assertEqual(original.stat().st_mode, before.st_mode)

    def test_continuation_rejects_another_pdf_version(self):
        changed = self.folder / "changed.pdf"
        changed.write_bytes(self.pdf.read_bytes() + b"\n% changed\n")
        with self.assertRaisesRegex(ExtractionError, "SOURCE_HASH_MISMATCH"):
            extract(changed, lang="eng", start=2, expected_sha256=self.digest)

    def test_resume_requires_the_original_hash(self):
        with self.assertRaisesRegex(ExtractionError, "EXPECTED_SOURCE_HASH_REQUIRED"):
            extract(self.pdf, lang="eng", start=2)

    def test_bounded_run_rejects_out_of_range_start(self):
        with self.assertRaisesRegex(ExtractionError, "PHYSICAL_PAGE_COUNT_INVALID_OR_RANGE"):
            extract(self.pdf, lang="eng", start=5, expected_sha256=self.digest)

    def test_rejects_non_pdf_with_an_extract_error(self):
        bogus = self.folder / "not.pdf"
        bogus.write_text("not a PDF")
        with self.assertRaisesRegex(ExtractionError, "PDFINFO_FAILED"):
            extract(bogus, lang="eng")

    def test_symlink_sources_are_rejected(self):
        link = self.folder / "link.pdf"
        link.symlink_to(self.pdf)
        with self.assertRaisesRegex(ExtractionError, "SOURCE_UNREADABLE"):
            snapshot(link, self.folder / "unused")

    def test_fifo_is_rejected_without_waiting_for_a_writer(self):
        fifo = self.folder / "pipe.pdf"
        os.mkfifo(fifo)
        with self.assertRaisesRegex(ExtractionError, "SOURCE_NOT_BOUNDED_REGULAR_FILE"):
            snapshot(fifo, self.folder / "unused")

    def test_missing_ocr_language_is_a_gap_not_visual_success(self):
        report = extract(self.pdf, lang="zzz", start=2, count=1,
                         expected_sha256=self.digest)
        self.assertEqual(report["pages"][0]["errorCode"], "TESSERACT_FAILED")
        self.assertEqual(report["pages"][0]["status"], "EXTRACTION_PENDING")

    def test_live_extractor_metadata_joins_canonical_observation_schema(self):
        module = CLI.parents[2] / "src/memory-v2/paicp/paicp-observations.mjs"
        script = """import {readFileSync} from 'node:fs';
const {assemblePdfObservations} = await import(process.argv[1]);
const report = JSON.parse(readFileSync(0, 'utf8'));
const result = assemblePdfObservations(report, [report]);
process.stdout.write(JSON.stringify(result));"""
        result = subprocess.run(["node", "--input-type=module", "-e", script, module.as_uri()],
                                input=json.dumps(self.report), text=True, capture_output=True, check=True)
        ledger = json.loads(result.stdout)
        self.assertEqual([p["ordinal"] for p in ledger["pages"]], [1, 2, 3, 4])
        self.assertTrue(ledger["complete"])
        self.assertFalse(ledger["accredited"])
        self.assertTrue(all(p["reviewRequired"] for p in ledger["pages"]))

    def test_cli_returns_metadata_but_neither_contents_nor_receipts(self):
        result = subprocess.run([sys.executable, str(CLI), str(self.pdf), "--lang",
                                 "eng", "--count", "1"], capture_output=True, check=True)
        output = json.loads(result.stdout)
        self.assertFalse(output["accredited"])
        self.assertTrue(output["pages"][0]["reviewRequired"])
        self.assertNotIn(b"Acta nativa", result.stdout)
        self.assertNotIn(b"receipt", result.stdout.lower())
        self.assertNotIn(b"EXAMINED", result.stdout)


if __name__ == "__main__":
    unittest.main()
