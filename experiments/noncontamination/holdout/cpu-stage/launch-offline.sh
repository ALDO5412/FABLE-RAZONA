#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
stage="$(dirname "$here")"
pys="$(readlink -f "$(command -v python)")"
pyr="$(dirname "$(dirname "$pys")")"
mode="${1:-default}"
case "$mode" in default|full) ;; *) exit 2;; esac
cd /tmp
exec env -i PATH=/usr/bin:/bin /usr/bin/timeout --kill-after=10 190 \
 /usr/bin/unshare -Urn /usr/bin/bwrap --unshare-ipc --unshare-pid --unshare-uts --die-with-parent \
 --ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/lib /lib --symlink usr/lib64 /lib64 \
 --ro-bind "$pyr" /python --ro-bind "$here/engine" /engine \
 --ro-bind "$here/models" /models --ro-bind "$here/model-lock.json" /model-lock.json \
 --ro-bind "$stage/docling_probe.py" /probe/docling_probe.py \
 --ro-bind "$stage/docling_baseline.py" /probe/docling_baseline.py \
 --dev /dev --proc /proc --tmpfs /tmp --dir /tmp/home --chdir /probe \
 --setenv HOME /tmp/home --setenv PYTHONPATH /engine:/probe --setenv PYTHONDONTWRITEBYTECODE 1 \
 --setenv HF_HUB_OFFLINE 1 --setenv TRANSFORMERS_OFFLINE 1 --setenv HF_HUB_DISABLE_TELEMETRY 1 \
 --setenv OTEL_SDK_DISABLED true --setenv CUDA_VISIBLE_DEVICES "" --setenv OMP_NUM_THREADS 2 \
 "/python/bin/$(basename "$pys")" -c 'import os,socket,sys,runpy; assert not os.path.exists("/workspace"); assert all(line.split(":")[0].strip()=="lo" for line in open("/proc/net/dev") if ":" in line); mode=sys.argv[1]; sys.argv=["/probe/docling_probe.py","--model-root","/models","--verified-model-manifest","/model-lock.json","--enable-test"]; sys.argv.extend(["--full-page-ocr"] if mode=="full" else []); runpy.run_path(sys.argv[0],run_name="__main__")' "$mode"
