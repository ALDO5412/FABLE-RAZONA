"""Offline PAICP candidate extractor; observations are never review receipts."""

import argparse
import csv
import hashlib
import io
import json
import os
from pathlib import Path
import re
import resource
import stat
import subprocess
import tempfile

TOOLS = {name: f"/usr/bin/{name}" for name in ("pdfinfo", "pdftotext", "pdftoppm", "tesseract")}
MAX_SOURCE = 512 * 1024**2
MAX_OUTPUT = 16 * 1024**2
MAX_PAGES = 100_000
FOLIO = re.compile(r"(?im)^\s*(?:foja|folio)\s*:?\s*([0-9]{1,8}(?:\s*[vr])?)\s*$")


class ExtractionError(Exception):
    pass


def fingerprint(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def restrict_process():
    resource.setrlimit(resource.RLIMIT_FSIZE, (MAX_OUTPUT, MAX_OUTPUT))
    resource.setrlimit(resource.RLIMIT_AS, (768 * 1024**2, 768 * 1024**2))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))


def run(tool, args, work, timeout):
    # No shell, network provider, user-provided executable, or inherited secrets.
    with tempfile.TemporaryFile(dir=work) as capture:
        try:
            result = subprocess.run(
                [TOOLS[tool], *map(str, args)], cwd=work, timeout=timeout,
                stdin=subprocess.DEVNULL, stdout=capture, stderr=subprocess.DEVNULL,
                check=False, preexec_fn=restrict_process,
                env={"PATH": "/usr/bin:/bin", "LANG": "C.UTF-8", "HOME": str(work),
                     "OMP_THREAD_LIMIT": "1"},
            )
        except subprocess.TimeoutExpired:
            raise ExtractionError(f"{tool.upper()}_TIMEOUT") from None
        except OSError:
            raise ExtractionError(f"{tool.upper()}_UNAVAILABLE") from None
        if result.returncode:
            raise ExtractionError(f"{tool.upper()}_FAILED")
        if capture.tell() >= MAX_OUTPUT:
            raise ExtractionError(f"{tool.upper()}_OUTPUT_LIMIT")
        capture.seek(0)
        return capture.read()


def snapshot(source, target):
    try:
        descriptor = os.open(source, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(descriptor, "rb") as original:
            info = os.fstat(original.fileno())
            if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= MAX_SOURCE:
                raise ExtractionError("SOURCE_NOT_BOUNDED_REGULAR_FILE")
            digest = hashlib.sha256()
            size = 0
            with target.open("xb") as copy:
                while chunk := original.read(1024**2):
                    size += len(chunk)
                    if size > MAX_SOURCE:
                        raise ExtractionError("SOURCE_LIMIT_EXCEEDED")
                    digest.update(chunk)
                    copy.write(chunk)
            after = os.fstat(original.fileno())
            if (info.st_size, info.st_mtime_ns, info.st_ctime_ns) != (
                    size, after.st_mtime_ns, after.st_ctime_ns):
                raise ExtractionError("SOURCE_CHANGED_DURING_COPY")
    except OSError:
        raise ExtractionError("SOURCE_UNREADABLE") from None
    return digest.hexdigest()


def ocr_lines(raw):
    lines = {}
    confidence = []
    try:
        for row in csv.DictReader(io.StringIO(raw.decode("utf-8")), delimiter="\t"):
            if row["level"] != "5" or not row["text"]:
                continue
            key = tuple(row[k] for k in ("block_num", "par_num", "line_num"))
            value = float(row["conf"])
            if not 0 <= value <= 100 or None in key:
                raise ValueError()
            lines.setdefault(key, []).append(row["text"])
            confidence.append(value)
    except (KeyError, ValueError, UnicodeError):
        raise ExtractionError("OCR_OUTPUT_INVALID") from None
    return "\n".join(" ".join(words) for words in lines.values()), confidence


def one_page(pdf, work, ordinal, lang, timeout):
    row = {"ordinal": ordinal, "status": "EXTRACTION_PENDING", "reviewRequired": True}
    image = work / "page.png"
    rotated = work / "rotated.png"
    try:
        select = ["-f", ordinal, "-l", ordinal]
        native = run("pdftotext", [*select, "-enc", "UTF-8", "-layout", pdf, "-"],
                     work, timeout).decode("utf-8").strip()
        # Render native pages too: a text layer need not include visual evidence.
        run("pdftoppm", [*select, "-r", 200, "-png", "-singlefile", pdf, work / "page"],
            work, timeout)
        row["renderSha256"] = fingerprint(image)
        if native:
            observed, status = native, "NATIVE_CANDIDATE"
            row["nativeTextWarning"] = "\ufffd" in native or "\x00" in native
        else:
            candidates = []
            # Use page layout's rotation first, and inspect other orientations when
            # confidence is poor or the page has no detected text.
            for angle in (0, 90, 180, 270):
                input_path = image
                if angle:
                    from PIL import Image
                    with Image.open(image) as pixels:
                        pixels.rotate(angle, expand=True).save(rotated)
                    input_path = rotated
                extracted, conf = ocr_lines(run("tesseract", [input_path, "stdout",
                    "-l", lang, "--psm", 6, "tsv"], work, timeout))
                mean = sum(conf) / len(conf) if conf else 0
                score = mean * min(len(conf), 10) / 10
                candidates.append((score, angle, extracted, conf))
                if angle == 0 and len(conf) >= 10 and mean >= 85:
                    break
            _, angle, observed, confidence = max(candidates, key=lambda item: item[0])
            status = "OCR_CANDIDATE" if confidence else "VISUAL_REVIEW_REQUIRED"
            row.update(ocrRotation=angle, ocrWordCount=len(confidence),
                       ocrLowConfidenceWords=sum(x < 80 for x in confidence))
        row["status"] = status
        labels = {" ".join(m.lower().split()) for m in FOLIO.findall(observed)}
        row["printedFolioCandidate"] = next(iter(labels)) if len(labels) == 1 else None
        row["folioAmbiguous"] = len(labels) > 1
        row["textSha256"] = hashlib.sha256(observed.encode("utf-8")).hexdigest()
        return row, observed
    except (ExtractionError, OSError, UnicodeError) as error:
        row["errorCode"] = str(error) if isinstance(error, ExtractionError) else "PAGE_OUTPUT_INVALID"
        return row, None
    finally:
        image.unlink(missing_ok=True)
        rotated.unlink(missing_ok=True)


def extract(source, *, lang, start=1, count=8, timeout=15, expected_sha256=None):
    if not 1 <= start <= MAX_PAGES or not 1 <= count <= 16 or not 0 < timeout <= 30:
        raise ExtractionError("CHUNK_OR_TIMEOUT_INVALID")
    if not re.fullmatch(r"[a-z]{3}(?:\+[a-z]{3}){0,2}", lang):
        raise ExtractionError("LANGUAGE_INVALID")
    if (start > 1 or expected_sha256 is not None) and not re.fullmatch(
            r"[0-9a-f]{64}", expected_sha256 or ""):
        raise ExtractionError("EXPECTED_SOURCE_HASH_REQUIRED")
    with tempfile.TemporaryDirectory(prefix="paicp-pdf-") as directory:
        work = Path(directory)
        pdf = work / "source.pdf"
        source_hash = snapshot(source, pdf)
        if expected_sha256 and expected_sha256 != source_hash:
            raise ExtractionError("SOURCE_HASH_MISMATCH")
        info = run("pdfinfo", [pdf], work, timeout).decode("utf-8", "replace")
        hits = re.findall(r"(?m)^Pages:\s*(\d+)\s*$", info)
        if len(hits) != 1 or not start <= int(hits[0]) <= MAX_PAGES:
            raise ExtractionError("PHYSICAL_PAGE_COUNT_INVALID_OR_RANGE")
        expected_pages = int(hits[0])
        pages = []
        for ordinal in range(start, min(expected_pages + 1, start + count)):
            observation, _ = one_page(pdf, work, ordinal, lang, timeout)
            pages.append(observation)
        if fingerprint(pdf) != source_hash:
            raise ExtractionError("WORKING_COPY_CHANGED")
        return {"schema": "PAICP-PDF-OBSERVATIONS/1", "sourceSha256": source_hash,
                "expectedPhysicalPages": expected_pages, "language": lang, "renderDpi": 200,
                "firstOrdinal": start, "pages": pages, "accredited": False}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("--lang", default="spa")
    parser.add_argument("--start", type=int, default=1)
    parser.add_argument("--count", type=int, default=8)
    parser.add_argument("--timeout", type=float, default=15)
    parser.add_argument("--expected-sha256")
    args = parser.parse_args()
    try:
        result = extract(args.source, lang=args.lang, start=args.start, count=args.count,
                         timeout=args.timeout, expected_sha256=args.expected_sha256)
    except ExtractionError as error:
        print(json.dumps({"errorCode": str(error), "accredited": False}))
        return 2
    print(json.dumps(result, sort_keys=True))
    return 1 if any(page["status"] == "EXTRACTION_PENDING" for page in result["pages"]) else 0


if __name__ == "__main__":
    raise SystemExit(main())
