"""Non-promotable offline Docling comparison using only a generated test document."""
from argparse import ArgumentParser
from hashlib import sha256
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter
import json
import os
import re
import resource

from docling_baseline import TABLE, SCAN, draw_fixture

VERSION="2.157.0"
HEX=re.compile(r"[0-9a-f]{64}")
LOCK_LIMIT=1024


def asset_digest(path):
    with path.open("rb") as f:
        from hashlib import file_digest
        return file_digest(f,"sha256").hexdigest()


def verify_model_manifest(root, declaration):
    if type(declaration) is not dict or set(declaration)!={"version","files"} or declaration["version"]!=VERSION:
        raise ValueError("MODEL_MANIFEST_REQUIRED")
    files=declaration["files"]
    if type(files) is not dict or not 1<=len(files)<=LOCK_LIMIT or not root.is_dir() or root.is_symlink():
        raise ValueError("MODEL_MANIFEST_REQUIRED")
    actual={}
    for path in root.rglob("*"):
        if path.is_symlink() or not (path.is_file() or path.is_dir()):
            raise ValueError("MODEL_LINK_OR_SPECIAL_FILE")
        if path.is_file():
            rel=path.relative_to(root).as_posix()
            if rel not in files or type(files[rel]) is not str or not HEX.fullmatch(files[rel]):
                raise ValueError("MODEL_FILE_UNPINNED")
            actual[rel]=asset_digest(path)
    if actual!=files:
        raise ValueError("MODEL_FILE_INTEGRITY")
    return sha256(json.dumps(declaration,sort_keys=True,separators=(",",":")).encode()).hexdigest()


def score(observations):
    """Compare one table on each physical page, without promoting inferred cells."""
    grouped={}
    for ordinal,matrix in observations:
        if ordinal not in (1,2) or ordinal in grouped:
            raise ValueError("AMBIGUOUS_PAGE_TABLE")
        grouped[ordinal]=matrix
    out=[]
    for ordinal,expected in enumerate((TABLE,SCAN),1):
        actual=grouped.get(ordinal,{})
        known={(i,j):v for i,row in enumerate(expected) for j,v in enumerate(row)}
        hits=sum(actual.get(k)==v for k,v in known.items())
        out.append({"physical_ordinal":ordinal,"exact_position_cells":hits,
                    "expected_cells":len(known),"extra_positions":len(set(actual)-set(known)),
                    "cell_claims_verified":False})
    return out


def probe(model_root,manifest_path,*,full_page_ocr=False):
    # Operator must separately enforce OS-level deny-egress and mount restrictions.
    # No support for arbitrary PDFs, credentials, provider URLs or reserved data.
    key=verify_model_manifest(model_root,json.loads(manifest_path.read_text(encoding="utf-8")))
    if version("docling")!=VERSION:
        raise RuntimeError("DOCLING_VERSION_NOT_PINNED")
    for k in ("HF_HUB_OFFLINE","TRANSFORMERS_OFFLINE"):
        os.environ[k]="1"
    from docling.datamodel.base_models import InputFormat,ConversionStatus
    from docling.datamodel.pipeline_options import PdfPipelineOptions,TesseractCliOcrOptions,TableFormerMode,OcrMode
    from docling.datamodel.accelerator_options import AcceleratorDevice,AcceleratorOptions
    from docling.document_converter import DocumentConverter,PdfFormatOption
    ocr=TesseractCliOcrOptions(lang=["eng"])
    if full_page_ocr:
        ocr.mode=OcrMode.FULL_PAGE
    cfg=PdfPipelineOptions(artifacts_path=model_root,enable_remote_services=False,
        allow_external_plugins=False,do_ocr=True,do_table_structure=True,
        accelerator_options=AcceleratorOptions(device=AcceleratorDevice.CPU,num_threads=2),
        document_timeout=120,ocr_options=ocr)
    cfg.table_structure_options.mode=TableFormerMode.ACCURATE
    converter=DocumentConverter(allowed_formats=[InputFormat.PDF],
        format_options={InputFormat.PDF:PdfFormatOption(pipeline_options=cfg)})
    with TemporaryDirectory(prefix="TEST-DOCLING-PROBE-") as d:
        pdf=Path(d)/"synthetic.pdf";draw_fixture(pdf);fingerprint=asset_digest(pdf);t=perf_counter()
        converted=converter.convert(pdf,raises_on_error=False,max_num_pages=2,max_file_size=20*1024**2)
        elapsed=perf_counter()-t
        if converted.status!=ConversionStatus.SUCCESS or converted.errors or asset_digest(pdf)!=fingerprint:
            raise RuntimeError("DOCLING_RESULT_INCOMPLETE")
        if set(converted.document.pages)!={1,2}:
            raise RuntimeError("DOCLING_PAGE_COVERAGE_INCOMPLETE")
        seen=[]
        for table in converted.document.tables:
            pages={p.page_no for p in table.prov}
            if len(pages)!=1:
                raise RuntimeError("DOCLING_TABLE_PAGE_AMBIGUOUS")
            cells={}
            for cell in table.data.table_cells:
                k=(cell.start_row_offset_idx,cell.start_col_offset_idx)
                if k in cells:
                    raise RuntimeError("DOCLING_DUPLICATE_CELL")
                cells[k]=cell.text.strip()
            seen.append((next(iter(pages)),cells))
        return {"contract":"FABLE-AUX-TABLE-PROBE/1","case_id":"TEST-DOCLING-HOLDOUT",
                "docling_version":VERSION,"source_sha256":fingerprint,"model_manifest_sha256":key,
                "pages":score(seen),"elapsed_s":elapsed,"printed_folio_verified":False,
                "ocr_mode":ocr.mode.value,"max_python_rss_kib":resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
                "authority":"TECHNICAL_CANDIDATE","ready_for_cases":False}


if __name__=="__main__":
    p=ArgumentParser()
    p.add_argument("--model-root",required=True,type=Path)
    p.add_argument("--verified-model-manifest",required=True,type=Path)
    p.add_argument("--enable-test",action="store_true")
    p.add_argument("--full-page-ocr",action="store_true")
    args=p.parse_args()
    if not args.enable_test:
        print(json.dumps({"status":"DISABLED","ready_for_cases":False}))
    else:
        print(json.dumps(probe(args.model_root,args.verified_model_manifest,full_page_ocr=args.full_page_ocr),sort_keys=True))
