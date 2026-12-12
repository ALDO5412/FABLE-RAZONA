"""Exercise real Cosign signing/verification with disposable keys and non-FABLE inputs."""
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile

binary = str(Path(sys.argv[1]).resolve())
helper = Path(__file__).with_name("verify_release.py")
outside = sys.argv[2]
assert Path("/proc/self/ns/net").readlink().as_posix() != outside
assert [line.split(":")[0].strip() for line in Path("/proc/net/dev").read_text().splitlines()[2:]] == ["lo"]
image = "registry.invalid/test/d06-python@sha256:" + "a"*64
commit = "b"*40
base = {"schema": "fable.d06.oci-release/v1", "component": "d06-python",
        "environment": "staging", "image": image, "source_commit": commit}


def run(args, *, ok=True):
    p = subprocess.run(args, cwd=root, env=env, capture_output=True, text=True, timeout=30)
    assert (p.returncode == 0) == ok, (args[0], p.returncode, p.stderr)
    return p


def sign(doc, name, key="trusted"):
    filename = name + ".json"
    bundle = name + ".bundle"
    (root / filename).write_text(json.dumps(doc))
    run([binary, "sign-blob", "--key", key + ".key", "--signing-config", "sign.json",
         "--trusted-root", "root.json", "--bundle", bundle, filename])
    return filename, bundle


def verify(statement, bundle, *, key="trusted", ok=True, expected_image=image, expected_commit=commit, tool=binary):
    p = run([sys.executable, str(helper), "--cosign", tool, "--key", key + ".pub",
             "--key-sha256", pinned, "--statement", statement, "--bundle", bundle,
             "--expected-image", expected_image, "--expected-commit", expected_commit], ok=ok)
    if ok:
        assert json.loads(p.stdout) == {
            "statement_verified": True, "runtime_verified": False, "ready_for_cases": False}


with tempfile.TemporaryDirectory() as d:
    root = Path(d)
    env = {"HOME": d, "PATH": os.environ["PATH"], "COSIGN_PASSWORD": secrets.token_hex(24)}
    run([binary, "signing-config", "create", "--out", "sign.json"])
    run([binary, "trusted-root", "create", "--out", "root.json"])
    for k in ["trusted", "other"]:
        run([binary, "generate-key-pair"])
        (root / "cosign.key").rename(root / (k + ".key"))
        (root / "cosign.pub").rename(root / (k + ".pub"))
    pinned = hashlib.sha256((root / "trusted.pub").read_bytes()).hexdigest()
    good_doc, good_sig = sign(base, "correct")
    verify(good_doc, good_sig)
    print("01 firma privada válida; no runtime acreditado")
    (root / "mutated.json").write_text(json.dumps(base) + " ")
    verify("mutated.json", good_sig, ok=False)
    print("02 alteración de bytes rechazada")
    verify(*sign(base, "wrong-signer", "other"), ok=False)
    verify(*sign(base, "wrong-anchor", "other"), key="other", ok=False)
    print("03 firmante y sustitución de ancla rechazados")
    verify(*sign({**base, "image": image.replace("a"*64, "c"*64)}, "wrong-image"), ok=False)
    print("04 digest de imagen distinto rechazado aunque esté firmado")
    verify(*sign({**base, "source_commit": "d"*40}, "wrong-commit"), ok=False)
    print("05 revisión distinta rechazada aunque esté firmada")
    verify(*sign({**base, "environment": "production"}, "wrong-environment"), ok=False)
    print("06 entorno no autorizado rechazado")
    b = json.loads((root / good_sig).read_text())
    b["verificationMaterial"]["tlogEntries"] = [{}]
    (root / "public.bundle").write_text(json.dumps(b))
    verify(good_doc, "public.bundle", ok=False)
    print("07 bundle con entrada de transparencia rechazado")
    b["mediaType"] = "application/vnd.dev.sigstore.bundle+json;version=0.1"
    (root / "legacy.bundle").write_text(json.dumps(b))
    verify(good_doc, "legacy.bundle", ok=False)
    verify(good_doc, good_sig, tool="/bin/true", ok=False)
    print("08 formato heredado y binario incorrecto rechazados")
