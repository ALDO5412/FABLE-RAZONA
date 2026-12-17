#!/usr/bin/env python3
"""Verify a private D06 OCI release statement. Never queries or trusts runtime self-reports."""
import argparse
import hashlib
import json
import pathlib
import re
import subprocess
import tempfile

COSIGN_SHA256 = "318a99ade4156a0c4113aa983b46c0a0830fa7896a096c63121ee47b610a94c6"
BUNDLE_TYPE = "application/vnd.dev.sigstore.bundle.v0.3+json"
ROOT = b'{"mediaType":"application/vnd.dev.sigstore.trustedroot+json;version=0.1"}'
SHA256 = r"[0-9a-f]{64}"
OCI = r"[a-z0-9][a-z0-9.-]*(?::[0-9]+)?(?:/[a-z0-9][a-z0-9._-]*)+@sha256:" + SHA256


def bounded(path, size):
    with pathlib.Path(path).open("rb") as stream:
        content = stream.read(size + 1)
    if not content or len(content) > size:
        raise ValueError("invalid file size")
    return content


def strict_json(raw):
    def unique(pairs):
        values = {}
        for key, value in pairs:
            if key in values:
                raise ValueError("duplicate field")
            values[key] = value
        return values
    return json.loads(raw.decode("utf-8"), object_pairs_hook=unique)


def verify(a):
    net = pathlib.Path("/proc/net/dev").read_text().splitlines()
    if [line.split(":")[0].strip() for line in net[2:]] != ["lo"]:
        raise ValueError("network-isolated execution is required")
    if not re.fullmatch(OCI, a.expected_image) or not re.fullmatch(r"[0-9a-f]{40}", a.expected_commit):
        raise ValueError("trusted reference must contain immutable image digest and full commit")
    if not re.fullmatch(SHA256, a.key_sha256):
        raise ValueError("trusted key digest required")
    key = bounded(a.key, 8192)
    if not key.startswith(b"-----BEGIN PUBLIC KEY-----") or hashlib.sha256(key).hexdigest() != a.key_sha256:
        raise ValueError("signing key is not the pinned trust anchor")
    statement = bounded(a.statement, 16384)
    bundle = bounded(a.bundle, 65536)
    b = strict_json(bundle)
    if not isinstance(b, dict) or set(b) != {"mediaType", "verificationMaterial", "messageSignature"} or b["mediaType"] != BUNDLE_TYPE:
        raise ValueError("only modern, local keyed bundles are accepted")
    keys = b["verificationMaterial"]
    if not isinstance(keys, dict) or set(keys) != {"publicKey"}:
        raise ValueError("no certificates, timestamps or public transparency records allowed")
    exe = bounded(a.cosign, 250_000_000)
    if hashlib.sha256(exe).hexdigest() != COSIGN_SHA256:
        raise ValueError("unexpected Cosign binary digest")
    with tempfile.TemporaryDirectory() as work:
        root = pathlib.Path(work)
        for name, data in {"cosign": exe, "key.pem": key, "statement.json": statement,
                           "bundle.json": bundle, "private-root.json": ROOT}.items():
            (root / name).write_bytes(data)
        (root / "cosign").chmod(0o500)
        proc = subprocess.run(
            [str(root / "cosign"), "verify-blob", "--key", "key.pem",
             "--trusted-root", "private-root.json", "--bundle", "bundle.json",
             "--insecure-ignore-tlog=true", "statement.json"],
            cwd=root, env={"HOME": work, "PATH": "/usr/bin:/bin", "LANG": "C"},
            stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL, timeout=20,
        )
    if proc.returncode:
        raise ValueError("Cosign did not verify the statement")
    expected = {"schema": "fable.d06.oci-release/v1", "component": "d06-python",
                "environment": "staging", "image": a.expected_image,
                "source_commit": a.expected_commit}
    if strict_json(statement) != expected:
        raise ValueError("signed statement does not match trusted staging reference")
    return {"statement_verified": True, "runtime_verified": False, "ready_for_cases": False}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    for flag in ("cosign", "key", "key-sha256", "bundle", "statement", "expected-image", "expected-commit"):
        p.add_argument("--" + flag, required=True)
    try:
        print(json.dumps(verify(p.parse_args())))
    except (ValueError, OSError, subprocess.SubprocessError) as exc:
        p.exit(1, f"D06 release not verified: {type(exc).__name__}\n")


if __name__ == "__main__":
    main()
