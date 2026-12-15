"""Read-only staging probe using Google's service-account credential implementation."""
import json
import logging
import os
import re
import stat
import sys
from urllib.parse import quote

SCOPE = "https://www.googleapis.com/auth/drive.readonly"
TOKEN_URI = "https://oauth2.googleapis.com/token"
FOLDER = "application/vnd.google-apps.folder"
ID = re.compile(r"[A-Za-z0-9_-]{1,200}\Z")
EMAIL = re.compile(r"[a-z][a-z0-9-]{4,28}[a-z0-9]@[a-z][a-z0-9-]{4,28}[a-z0-9]\.iam\.gserviceaccount\.com\Z")


class ProbeError(Exception):
    pass


def require(condition, code):
    if not condition:
        raise ProbeError(code)


def credential_info(payload):
    key, path = payload.get("key_json"), payload.get("key_file")
    require(bool(key) != bool(path), "GOOGLE_SERVICE_ACCOUNT_KEY_AMBIGUOUS" if key and path else "GOOGLE_SERVICE_ACCOUNT_KEY_REQUIRED")
    if path:
        try:
            descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
            with os.fdopen(descriptor, "rb") as source:
                metadata = os.fstat(source.fileno())
                require(stat.S_ISREG(metadata.st_mode) and not metadata.st_mode & 0o077 and metadata.st_uid == os.getuid(),
                        "GOOGLE_SERVICE_ACCOUNT_KEY_FILE_UNSAFE")
                key = source.read(65537)
        except ProbeError:
            raise
        except Exception:
            raise ProbeError("GOOGLE_SERVICE_ACCOUNT_KEY_FILE_UNSAFE") from None
    try:
        require(isinstance(key, (str, bytes)) and len(key) <= 65536, "GOOGLE_SERVICE_ACCOUNT_CREDENTIALS_INVALID")
        info = json.loads(key)
    except ProbeError:
        raise
    except Exception:
        raise ProbeError("GOOGLE_SERVICE_ACCOUNT_CREDENTIALS_INVALID") from None
    email = payload.get("expected_email", "")
    require(isinstance(email, str) and EMAIL.fullmatch(email), "GOOGLE_SERVICE_ACCOUNT_EMAIL_REQUIRED")
    require(isinstance(info, dict) and info.get("type") == "service_account" and info.get("token_uri") == TOKEN_URI
            and info.get("universe_domain", "googleapis.com") == "googleapis.com"
            and not any(field in info for field in ("subject", "refresh_token", "client_secret")),
            "GOOGLE_SERVICE_ACCOUNT_CREDENTIALS_INVALID")
    require(info.get("client_email") == email and email.endswith("@" + str(info.get("project_id")) + ".iam.gserviceaccount.com"),
            "GOOGLE_SERVICE_ACCOUNT_IDENTITY_MISMATCH")
    return info


def probe(payload):
    try:
        require(isinstance(payload, dict), "GOOGLE_SERVICE_ACCOUNT_CONFIGURATION_INVALID")
        require(isinstance(payload.get("test_file_id"), str) and ID.fullmatch(payload["test_file_id"]),
                "GOOGLE_SERVICE_ACCOUNT_FILE_REQUIRED")
        folder_id = payload.get("test_folder_id")
        require(folder_id is None or isinstance(folder_id, str) and ID.fullmatch(folder_id),
                "GOOGLE_SERVICE_ACCOUNT_CONFIGURATION_INVALID")
        info = credential_info(payload)
        try:
            from google.oauth2 import service_account
            from google.auth.transport.requests import Request
            import requests
        except ImportError:
            raise ProbeError("GOOGLE_SERVICE_ACCOUNT_DEPENDENCY_MISSING") from None
        try:
            credentials = service_account.Credentials.from_service_account_info(info, scopes=[SCOPE])
            require(credentials.service_account_email == payload["expected_email"], "GOOGLE_SERVICE_ACCOUNT_IDENTITY_MISMATCH")
        except ProbeError:
            raise
        except Exception:
            raise ProbeError("GOOGLE_SERVICE_ACCOUNT_CREDENTIALS_INVALID") from None
        with requests.Session() as session:
            request = Request(session=session)

            def bounded_request(*args, **kwargs):
                url = kwargs.get("url", args[0] if args else None)
                require(url == TOKEN_URI and kwargs.get("method", "GET") == "POST", "GOOGLE_SERVICE_ACCOUNT_AUTH_FAILED")
                kwargs.update(timeout=15, allow_redirects=False)
                return request(*args, **kwargs)

            try:
                credentials.refresh(bounded_request)
                require(isinstance(credentials.token, str) and bool(credentials.token), "GOOGLE_SERVICE_ACCOUNT_AUTH_FAILED")
            except Exception:
                raise ProbeError("GOOGLE_SERVICE_ACCOUNT_AUTH_FAILED") from None

            def metadata(file_id):
                try:
                    response = session.get("https://www.googleapis.com/drive/v3/files/" + quote(file_id, safe=""),
                        params={"fields": "id,mimeType,trashed,parents", "supportsAllDrives": "true"},
                        headers={"Authorization": "Bearer " + credentials.token}, timeout=15, allow_redirects=False)
                    if response.status_code != 200:
                        code = "GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_" + str(response.status_code)
                        raise ProbeError(code if response.status_code in (400, 401, 403, 404, 429, 500, 502, 503, 504)
                                         else "GOOGLE_SERVICE_ACCOUNT_DRIVE_UNAVAILABLE")
                    require(len(response.content) <= 16384, "GOOGLE_SERVICE_ACCOUNT_DRIVE_UNAVAILABLE")
                    value = response.json()
                    require(isinstance(value, dict), "GOOGLE_SERVICE_ACCOUNT_DRIVE_UNAVAILABLE")
                    return value
                except ProbeError:
                    raise
                except Exception:
                    raise ProbeError("GOOGLE_SERVICE_ACCOUNT_DRIVE_UNAVAILABLE") from None

            file = metadata(payload["test_file_id"])
            require(file.get("id") == payload["test_file_id"] and file.get("trashed") is False
                    and isinstance(file.get("mimeType"), str) and file["mimeType"] != FOLDER,
                    "GOOGLE_SERVICE_ACCOUNT_FILE_MISMATCH")
            if folder_id:
                folder = metadata(folder_id)
                require(folder.get("id") == folder_id and folder.get("mimeType") == FOLDER and folder.get("trashed") is False
                        and folder_id in file.get("parents", []), "GOOGLE_SERVICE_ACCOUNT_FOLDER_MISMATCH")
        return {"status": "PASS", "auth_mode": "service_account", "scope": SCOPE, "read_only": True,
                "expected_identity_verified": True, "file_checked": True, "folder_checked": bool(folder_id)}
    except ProbeError as error:
        return {"status": "FAIL", "error": str(error)}
    except Exception:
        return {"status": "FAIL", "error": "GOOGLE_SERVICE_ACCOUNT_RUNNER_FAILED"}


if __name__ == "__main__":
    logging.disable(logging.CRITICAL)
    if "--execute" not in sys.argv:
        print("PLAN_ONLY: read-only staging service-account probe; no credentials loaded.")
    else:
        try:
            raw = sys.stdin.buffer.read(131073)
            require(len(raw) <= 131072, "GOOGLE_SERVICE_ACCOUNT_CONFIGURATION_INVALID")
            result = probe(json.loads(raw))
        except Exception:
            result = {"status": "FAIL", "error": "GOOGLE_SERVICE_ACCOUNT_CONFIGURATION_INVALID"}
        print(json.dumps(result))
        sys.exit(0 if result["status"] == "PASS" else 1)
