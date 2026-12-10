"""Two synthetic pages only, no user input PDFs or sources."""
from io import BytesIO
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

TABLE=(("CODIGO","CANTIDAD","MONTO"),("K71","8","15640"),("M08","6","90410"))
SCAN=(("CODIGO","CANTIDAD","MONTO"),("F72","6","14050"),("G18","9","27160"),("H93","15","93540"))
FONT="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

def draw_fixture(path):
 p=canvas.Canvas(str(path),pagesize=(612,792),invariant=1)
 p.setFont("Helvetica",15)
 p.drawString(92,710,"Foja 72")
 p.drawString(92,682,"Planilla TEST. Sin valor probatorio.")
 p.setFont("Helvetica",13)
 for i,row in enumerate(TABLE):
  for j,item in enumerate(row): p.drawString(108+j*145,599-i*38,item)
 for x in (92,237,382,527): p.line(x,506,x,624)
 for y in (506,544,582,624): p.line(92,y,527,y)
 p.showPage()
 img=Image.new("RGB",(1275,1650),(248,248,248));d=ImageDraw.Draw(img)
 d.text((185,164),"Foja 73. REGISTRO TEST",font=ImageFont.truetype(FONT,34),fill=(15,15,15))
 d.ellipse((895,244,1090,390),outline=(30,40,90),width=5)
 d.text((920,298),"COPIA",font=ImageFont.truetype(FONT,30),fill=(50,70,150))
 for x in (170,470,760,1095): d.line((x,468,x,835),fill=(30,30,30),width=3)
 for y in (468,560,650,743,835): d.line((170,y,1095,y),fill=(30,30,30),width=3)
 for i,row in enumerate(SCAN):
  for j,item in enumerate(row):
   d.text((214+j*300,490+i*91),item,font=ImageFont.truetype(FONT,32),fill=(10,10,10))
 img=img.rotate(1.6,resample=Image.Resampling.BICUBIC,fillcolor=(240,240,240))
 io=BytesIO();img.save(io,format="PNG");io.seek(0)
 p.drawImage(ImageReader(io),0,0,width=612,height=792)
 p.showPage();p.save()

from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
import importlib.util
import json
def load_canonical(path):
    spec=importlib.util.spec_from_file_location("canonical_extract_pdf",path)
    if not spec or not spec.loader:
        raise ValueError("canonical extractor missing")
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def run_baseline(canonical):
    with TemporaryDirectory(prefix="TEST-DOCLING-HOLDOUT-") as d:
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
                "case":"TEST-DOCLING-HOLDOUT","synthetic":True,"original_sha256":initial,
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
