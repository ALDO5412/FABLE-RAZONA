"""Tantivy vs SQLite FTS5 on generated Spanish text, no persistent index."""
from argparse import ArgumentParser
import json
from resource import RUSAGE_SELF,getrusage
import sqlite3
from time import perf_counter
from hashlib import sha256

WORDS=("copago","fiscalización","resolución","cronología","recepción")
TOKENS=("copago","fiscalizacion","resolucion","cronologia","recepcion")
GENERAL=("registro traslado ordinario","antecedente presupuestario anual",
         "anexo administrativo del periodo","comunicación recibida sin observaciones")


def corpus(n):
    wanted={term:set() for term in TOKENS}
    inserts={}
    for j,key in enumerate(TOKENS):
        for j2 in range(3):
            ordinal=1+(j*7+j2*139)%n
            inserts[ordinal]=WORDS[j]
            wanted[key].add(ordinal)
    return [(i, GENERAL[i%len(GENERAL)]+" "+inserts.get(i,"")) for i in range(1,n+1)],wanted


def run(engine,n):
    if n not in (1000,5000,10000,50000,100000):
        raise ValueError("approved synthetic sizes only")
    rows,expected=corpus(n)
    origin=perf_counter()
    if engine=="tantivy":
        import tantivy
        builder=tantivy.SchemaBuilder()
        builder.add_text_field("body",stored=False,tokenizer_name="fable_es")
        builder.add_unsigned_field("ordinal",stored=True,indexed=False)
        index=tantivy.Index(builder.build(),path=None)
        tokenizer=(tantivy.TextAnalyzerBuilder(tantivy.Tokenizer.simple())
                   .filter(tantivy.Filter.lowercase()).filter(tantivy.Filter.ascii_fold()).build())
        index.register_tokenizer("fable_es",tokenizer)
        writer=index.writer(heap_size=16000000,num_threads=1)
        for i,body in rows:
            doc=tantivy.Document()
            doc.add_unsigned("ordinal",i)
            doc.add_text("body",body)
            writer.add_document(doc)
        writer.commit();index.reload()
        searcher=index.searcher()
        def search(term):
            hits=searcher.search(index.parse_query(term,["body"]),limit=10).hits
            return [searcher.doc(ptr).get_first("ordinal") for _,ptr in hits]
    else:
        db=sqlite3.connect(":memory:")
        db.execute('CREATE VIRTUAL TABLE search USING fts5(body,tokenize="unicode61 remove_diacritics 2")')
        db.executemany("INSERT INTO search(rowid,body) VALUES(?,?)",rows)
        db.commit()
        def search(term):
            return [r[0] for r in db.execute("SELECT rowid FROM search WHERE search MATCH ? ORDER BY rank LIMIT 10",(term,))]
    built=perf_counter()
    got={}
    for term in TOKENS:
        got[term]=search(term)
    done=perf_counter()
    hits=sum(len(expected[k].intersection(got[k])) for k in TOKENS)
    relevant=sum(len(x) for x in expected.values())
    returned=sum(len(x) for x in got.values())
    canonical={k:sorted(hits) for k,hits in got.items()}
    return {"engine":engine,"rows":n,"retrieval_sec_5_queries":done-built,
            "index_sec":built-origin,"recall_at_10":hits/relevant,"precision_returned":hits/returned if returned else None,
            "return_ids_sha256":sha256(json.dumps(canonical,sort_keys=True).encode()).hexdigest(),
            "peak_rss_kib":getrusage(RUSAGE_SELF).ru_maxrss,"stored_source_text":engine=="sqlite",
            "ephemeral":True,"synthetic_text_not_pdf":True}


if __name__=="__main__":
    p=ArgumentParser();p.add_argument("engine",choices=["tantivy","sqlite"]);p.add_argument("n",type=int)
    a=p.parse_args();print(json.dumps(run(a.engine,a.n),sort_keys=True))
