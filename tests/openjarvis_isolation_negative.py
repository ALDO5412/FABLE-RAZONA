"""Negative isolation probes. Must run INSIDE the hardened CI Docker container."""
import ctypes
import errno
import json
import os
from pathlib import Path
import socket

def denied(action, expected):
    try:
        action()
    except OSError as exc:
        if exc.errno not in (errno.EPERM, errno.EACCES, errno.EROFS, errno.ENETUNREACH, errno.EHOSTUNREACH):
            raise AssertionError(f"{expected}: unexpected errno {exc.errno}") from exc
        return exc.errno
    raise AssertionError(f"{expected}: unexpectedly permitted")

def main():
    assert os.geteuid() == 65534, "unprivileged UID required"
    assert int(Path("/proc/self/status").read_text().split("CapEff:")[1].split()[0], 16) == 0, "effective capabilities nonzero"
    assert not Path("/fable/.git").exists(), "git metadata mounted"
    assert not Path("/fable/README.md").exists(), "unallowlisted FABLE source mounted"
    assert not Path("/fable/institutional_cases").exists(), "institutional case directory mounted"
    filesystem_errno = denied(lambda: Path("/etc/openjarvis-p0-probe").write_text("SYNTHETIC_TEST"), "filesystem write")
    model_errno = denied(lambda: Path("/model/openjarvis-p0-probe").write_text("SYNTHETIC_TEST"), "model mount write")
    network_errno = denied(lambda: socket.create_connection(("1.1.1.1", 53), timeout=1), "external network")
    libc = ctypes.CDLL(None, use_errno=True)
    # unshare(CLONE_NEWNS): restricted namespace syscall, requires CAP_SYS_ADMIN
    rc = libc.unshare(ctypes.c_int(0x00020000))
    if rc != -1 or ctypes.get_errno() not in (errno.EPERM, errno.EACCES):
        raise AssertionError("unshare(CLONE_NEWNS) unexpectedly permitted")
    print(json.dumps({"result": "PASS", "uid_nonroot": True, "capabilities_zero": True,
        "filesystem_write_denied_errno": filesystem_errno, "model_write_denied_errno": model_errno,
        "network_denied_errno": network_errno, "unshare_namespace_denied_errno": ctypes.get_errno(),
        "institutional_paths_absent": True}, sort_keys=True))

if __name__ == "__main__":
    main()
