"""Benchmark actual Poppler extraction of generated native-text PDFs (no OCR)."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
from resource import getrusage,RUSAGE_CHILDREN
import subprocess
from tempfile import TemporaryDirectory
from time import perf_counter

SIZES=(1000,5000,10000,50000,100000)


def write_fixture(path,n):
    if n not in SIZES:
        raise ValueError("approved test size only")
    offsets=[]
    with path.open("wb") as f:
        f.write(b"%PDF-1.4\n")
        def obj(i,b):
            offsets.append(f.tell())
            f.write(f"{i} 0 obj\n".encode()+b+b"\nendobj\n")
        obj(1,b"<< /Type /Catalog /Pages 2 0 R >>")
        kids=b" ".join(f"{4+i*2} 0 R".encode() for i in range(n))
        obj(2,f"<< /Type /Pages /Count {n} /Kids [ ".encode()+kids+b" ] >>")
        obj(3,b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
        for i in range(n):
            page=4+2*i
            obj(page,(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] "
              f"/Resources << /Font << /F1 3 0 R >> >> /Contents {page+1} 0 R >>").encode())
            message=(f"BT /F1 12 Tf 20 240 Td (FABLE TEST PAGE {i+1:06d}) Tj ET\n").encode()
            obj(page+1,f"<< /Length {len(message)} >>\nstream\n".encode()+message+b"endstream")
        xref=f.tell()
        f.write(f"xref\n0 {len(offsets)+1}\n0000000000 65535 f \n".encode())
        for o in offsets:
            f.write(f"{o:010d} 00000 n \n".encode())
        f.write(f"trailer\n<< /Size {len(offsets)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())


def main(n):
    with TemporaryDirectory(prefix="test-fable-pdf-") as d:
        p=Path(d)/"fixture.pdf";out=Path(d)/"pages.txt"
        t0=perf_counter();write_fixture(p,n);t1=perf_counter()
        with p.open("rb") as f:
            original=sha256(f.read()).hexdigest()
        subprocess.run(["/usr/bin/pdftotext","-enc","UTF-8",str(p),str(out)],check=True,timeout=120)
        t2=perf_counter()
        text=out.read_bytes()
        pages=text.split(b"\f")
        verified=sum(x==f"FABLE TEST PAGE {i+1:06d}".encode()
                     for i,x in enumerate(v.strip() for v in pages[:-1]))
        if len(pages)!=n+1 or pages[-1] or verified!=n:
            raise RuntimeError("TEST_PAGE_MISMATCH")
        return {"pages":n,"verified_ordinal_text":verified,"engine":"Poppler pdftotext",
                "synthetic_native_text_not_ocr":True,"actual_pdf_bytes":p.stat().st_size,
                "fixture_sec":t1-t0,"extract_sec_with_input_hash":t2-t1,
                "peak_subprocess_rss_kib":getrusage(RUSAGE_CHILDREN).ru_maxrss,
                "input_sha256":original,"output_sha256":sha256(text).hexdigest()}


if __name__=="__main__":
    parser=ArgumentParser();parser.add_argument("n",type=int,choices=SIZES)
    print(json.dumps(main(parser.parse_args().n),sort_keys=True))
