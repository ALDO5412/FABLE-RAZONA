"""Reproducible mixed-page benchmark, generated in memory; never opens a supplied dossier."""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
import importlib.util
import json
import sys

from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

TABLE=(("ITEM","CANTIDAD","PESOS"),("A01","2","13000"),("A02","3","25000"))
SCAN=(("ITEM","CANTIDAD","PESOS"),("B03","4","37000"),("B04","5","49000"))
FONT="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def draw_fixture(path):
    p=canvas.Canvas(str(path),pagesize=(612,792),invariant=1)
    p.setFont("Helvetica",15)
    p.drawString(90,710,"Foja 51")
    p.drawString(90,680,"Registro TEST de conformidad nativa.")
    for i,row in enumerate(TABLE):
        for j,item in enumerate(row):
            p.drawString(104+j*147,600-i*42,item)
    for x in [90,237,384,530]:
        p.line(x,493,x,625)
    for y in [493,537,581,625]:
        p.line(90,y,530,y)
    p.showPage()
    im=Image.new("RGB",(1400,1100),"white")
    font=ImageFont.truetype(FONT,49)
    d=ImageDraw.Draw(im)
    d.text((110,125),"Foja 51 v",font=font,fill="black")
    d.text((110,216),"Anexo de control TEST escaneado",font=font,fill="black")
    for i,row in enumerate(SCAN):
        for j,item in enumerate(row):
            d.text((130+j*383,410+i*123),item,font=font,fill="black")
    for x in [100,483,866,1249]:
        d.line((x,376,x,744),fill="black",width=3)
    for y in [376,499,622,744]:
        d.line((100,y,1249,y),fill="black",width=3)
    buf=BytesIO()
    im.save(buf,"PNG")
    p.drawImage(ImageReader(buf),30,180,552,434)
    p.showPage()
    p.save()


def load_canonical(path):
    spec=importlib.util.spec_from_file_location("canonical_extract_pdf",path)
    if not spec or not spec.loader:
        raise ValueError("canonical extractor missing")
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run_baseline(canonical):
    with TemporaryDirectory(prefix="TEST-DOCLING-MIXED-") as d:
        wd=Path(d);f=wd/"synthetic.pdf"
        draw_fixture(f);initial=sha256(f.read_bytes()).hexdigest();t=perf_counter()
        m=load_canonical(canonical)
        manifest=m.extract(f,lang="eng",count=2,expected_sha256=initial)
        rows=[]
        for i,wanted in enumerate((TABLE,SCAN),1):
            page,observed=m.one_page(f,wd,i,"eng",15)
            words=set((observed or "").split())
            expected=[v for row in wanted for v in row]
            rows.append({"ordinal":i,"status":page["status"],
                "printed_folio_candidate":page.get("printedFolioCandidate"),
                "known_tokens_detected":sum(x in words for x in expected),
                "expected_tokens":len(expected),
                "structured_cells_returned_by_interface":0,
                "expected_structured_cells":len(expected)})
        if len(manifest["pages"])!=2 or manifest["expectedPhysicalPages"]!=2 or initial!=sha256(f.read_bytes()).hexdigest():
            raise RuntimeError("FIXTURE_BASELINE_UNVERIFIED")
        return {"engine":"canonical Poppler/Tesseract extractor",
                "case":"TEST-DOCLING-MIXED","synthetic":True,"original_sha256":initial,
                "original_preserved":True,"physical_pages":manifest["expectedPhysicalPages"],
                "elapsed_s_including_second_pass":perf_counter()-t,"pages":rows,
                "no_docling_run":True,"ready_for_cases":False}


def main():
    p=ArgumentParser()
    p.add_argument("--canonical",required=True,type=Path)
    a=p.parse_args()
    print(json.dumps(run_baseline(a.canonical),ensure_ascii=True,sort_keys=True))

if __name__=="__main__":
    main()
