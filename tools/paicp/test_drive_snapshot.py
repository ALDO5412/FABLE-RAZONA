import hashlib
from pathlib import Path
import unittest
from drive_snapshot import (
    FOLDER, FixtureDestination, FixtureCredential, DriveFault, SCOPE,
    _inspect_fixture, _consume_fixture_pdf, list_fixture_from_google,
)
ROOT="ROOT-FIXTURE"
SUB="FOLDER-FIXTURE"
PDF="PDF-FIXTURE"
CASE="TEST-CASE-DRIVE"
RAW=b"%PDF-1.4\nfixture\n"
SHA=hashlib.sha256(RAW).hexdigest()
target=FixtureDestination(CASE,ROOT)

def obj(id,kind="application/pdf",parent=None):
    r={"id":id,"version":"9007199254740993","mimeType":kind,"trashed":False,"ownedByMe":True,"shared":False}
    if parent:r["parents"]=[parent]
    if kind!="application/vnd.google-apps.folder":
        r.update(size=str(len(RAW)),sha256Checksum=SHA)
    return r

def fake():
    def load(path,query):
        if path=="/"+ROOT:return {**obj(ROOT,FOLDER),"appProperties":{"fable_fixture_case":CASE}}
        if path=="/"+SUB:return obj(SUB,FOLDER,ROOT)
        if path=="/"+PDF:return obj(PDF,parent=SUB)
        if query["q"].startswith("'"+ROOT+"'"):
            return {"files":[obj(SUB,FOLDER,ROOT)],"nextPageToken":"NEXT"} if "pageToken" not in query else {"files":[obj("SHEET-KEY","application/vnd.google-apps.spreadsheet",ROOT)]}
        return {"files":[obj(PDF,parent=SUB)]}
    return load

class DriveSnapshotTests(unittest.TestCase):
    def test_two_passes_preserve_folders_and_unsupported_documents(self):
        x=_inspect_fixture(fake(),target)
        self.assertEqual([r["disposition"] for r in x["inventory"]["entries"]],["FOLDER","DECLARED_SHA256_ONLY","UNSUPPORTED_FORMAT"])
        self.assertEqual(x["matching_listings"],2)
        self.assertFalse(x["atomic_snapshot_verified"])
        self.assertFalse(x["source_bytes_verified"])
        self.assertFalse(x["real_case_authorized"])

    def test_unmarked_root_blocks_before_listing(self):
        calls=[]
        def load(path,query):
            calls.append(path)
            return obj(ROOT,FOLDER)
        with self.assertRaisesRegex(DriveFault,"DRIVE_FIXTURE_REQUIRED"):
            _inspect_fixture(load,target)
        self.assertEqual(calls,["/"+ROOT])

    def test_incomplete_repeated_or_cross_folder_metadata_fail(self):
        for problem in ("incomplete","repeat","foreign","shared","shortcut"):
            with self.subTest(problem=problem):
                def load(path,query):
                    if path:return fake()(path,query)
                    if problem=="incomplete":return {"files":[],"incompleteSearch":True}
                    if problem=="repeat":return {"files":[],"nextPageToken":"LOOP"}
                    if problem=="foreign":return {"files":[obj(PDF,parent=SUB)]}
                    if problem=="shared":return {"files":[{**obj(PDF,parent=ROOT),"shared":True}]}
                    return {"files":[obj(PDF,"application/vnd.google-apps.shortcut",ROOT)]}
                with self.assertRaises(DriveFault):
                    _inspect_fixture(load,target)

    def test_unstable_second_listing_cannot_look_complete(self):
        requests=0
        def load(path,query):
            nonlocal requests
            r=fake()(path,query)
            if path=="" and query["q"].startswith("'"+SUB+"'"):
                requests+=1
                if requests==2:r["files"][0]["version"]="9007199254740994"
            return r
        with self.assertRaisesRegex(DriveFault,"DRIVE_INVENTORY_CHANGED"):
            _inspect_fixture(load,target)

    @staticmethod
    def stream(key,path):
        path.write_bytes(RAW)
        return len(RAW),SHA

    def test_verified_bytes_and_revision_reach_consumer_once_and_temporary_is_removed(self):
        paths=[]
        def consume(path,source):
            paths.append(path)
            self.assertEqual(path.read_bytes(),RAW)
            self.assertEqual(source["version"],"9007199254740993")
            self.assertEqual(source["sha256"],SHA)
            self.assertTrue(source["fileId"].startswith("TEST-DRIVE-"))
            return "consumed"
        self.assertEqual(_consume_fixture_pdf(fake(),self.stream,target,PDF,consume),"consumed")
        self.assertFalse(Path(paths[0]).exists())

    def test_outside_snapshot_does_not_fetch_media(self):
        with self.assertRaisesRegex(DriveFault,"DRIVE_PDF_OUTSIDE_SCOPE"):
            _consume_fixture_pdf(fake(),lambda *a:self.fail("unexpected media"),
                target,"OUTSIDE-KEY",lambda *a:self.fail("unexpected consumer"))

    def test_post_download_mutation_and_mismatch_reject_before_consumer(self):
        for change in ("bytes","version","parent"):
            with self.subTest(change=change):
                mutated=False
                def load(path,args):
                    r=fake()(path,args)
                    if mutated and path=="/"+PDF:
                        if change=="version":r["version"]="9007199254740994"
                        if change=="parent":r["parents"]=["OUTSIDE-KEY"]
                    return r
                def stream(key,p):
                    nonlocal mutated
                    mutated=True
                    size,digest=self.stream(key,p)
                    return size,"a"*64 if change=="bytes" else digest
                with self.assertRaises(DriveFault):
                    _consume_fixture_pdf(load,stream,target,PDF,lambda *a:self.fail("unexpected consumer"))

    def test_credentials_are_not_printed_and_metadata_scope_is_required(self):
        key="X"*30
        c=FixtureCredential(key,SCOPE)
        self.assertNotIn(key,repr(c))
        with self.assertRaisesRegex(DriveFault,"DRIVE_METADATA_CREDENTIAL_REQUIRED"):
            list_fixture_from_google(target,FixtureCredential(key,"https://www.googleapis.com/auth/drive"))

if __name__=="__main__":
    unittest.main()
