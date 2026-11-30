"""PJUD evidence integrity precheck; not an authenticity or semantic verifier."""
from hashlib import sha256
from urllib.parse import urlsplit

OFFICIAL_HOSTS = frozenset(("juris.pjud.cl", "www.pjud.cl"))

def check_document_integrity(url, document, expected_sha256):
    """Check provenance locator and byte integrity only. Never grants legal PASS."""
    try:
        if not isinstance(url, str) or any(ord(c) < 33 for c in url):
            return False
        parsed = urlsplit(url)
        if (parsed.scheme != "https" or parsed.hostname not in OFFICIAL_HOSTS
                or parsed.username is not None or parsed.password is not None
                or parsed.port not in (None, 443) or not parsed.path
                or parsed.fragment):
            return False
        if not isinstance(document, bytes) or not document or len(document) > 20 * 1024 * 1024:
            return False
        return sha256(document).hexdigest() == expected_sha256
    except (ValueError, TypeError):
        return False
