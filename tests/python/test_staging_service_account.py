import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import MagicMock, patch

SPEC = importlib.util.spec_from_file_location("staging_service_account", Path(__file__).resolve().parents[2] / "scripts/staging-service-account.py")
module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)


class ServiceAccountPreflightTests(unittest.TestCase):
    def payload(self):
        return {"key_json": json.dumps({"type": "service_account", "project_id": "synthetic-project",
            "client_email": "fable-razona-staging@synthetic-project.iam.gserviceaccount.com",
            "token_uri": module.TOKEN_URI, "private_key": "synthetic-not-a-real-key"}),
            "expected_email": "fable-razona-staging@synthetic-project.iam.gserviceaccount.com",
            "test_file_id": "synthetic-file", "test_folder_id": "synthetic-folder"}

    def response(self, data, status=200):
        response = MagicMock(status_code=status, content=json.dumps(data).encode())
        response.json.return_value = data
        return response

    def run_probe(self, payload=None, status=200, folder_parent="synthetic-folder", auth_error=False, constructor_error=False):
        payload = payload or self.payload()
        with patch("google.oauth2.service_account.Credentials.from_service_account_info") as factory, \
             patch("google.auth.transport.requests.Request") as request, patch("requests.Session") as session_factory:
            credentials = factory.return_value
            credentials.service_account_email = payload["expected_email"]
            credentials.token = "synthetic-private-access-token"
            if constructor_error:
                factory.side_effect = ValueError("private-key-error-must-not-leak")
            if auth_error:
                credentials.refresh.side_effect = ValueError("private-auth-response-must-not-leak")
            else:
                credentials.refresh.side_effect = lambda transport: transport(url=module.TOKEN_URI, method="POST", body=b"synthetic-assertion")
            session = session_factory.return_value.__enter__.return_value
            session.get.side_effect = [
                self.response({"id": "synthetic-file", "mimeType": "application/vnd.google-apps.document", "trashed": False, "parents": [folder_parent]}, status),
                self.response({"id": "synthetic-folder", "mimeType": module.FOLDER, "trashed": False})]
            result = module.probe(payload)
            return result, factory, credentials, request, session

    def test_real_google_sdk_factory_contract_and_read_only_probe(self):
        result, factory, credentials, request, session = self.run_probe()
        self.assertEqual(result["status"], "PASS")
        factory.assert_called_once()
        self.assertEqual(factory.call_args.kwargs["scopes"], [module.SCOPE])
        credentials.refresh.assert_called_once()
        self.assertFalse(request.return_value.call_args.kwargs["allow_redirects"])
        self.assertEqual(request.return_value.call_args.kwargs["timeout"], 15)
        self.assertEqual(session.get.call_count, 2)
        for call in session.get.call_args_list:
            self.assertTrue(call.args[0].startswith("https://www.googleapis.com/drive/v3/files/"))
            self.assertFalse(call.kwargs["allow_redirects"])
            self.assertEqual(call.kwargs["timeout"], 15)
        session.post.assert_not_called()
        self.assertNotIn("synthetic-private-access-token", json.dumps(result))
        self.assertNotIn(self.payload()["expected_email"], json.dumps(result))

    def test_explicit_file_source_requires_owner_only_regular_file(self):
        with tempfile.TemporaryDirectory() as directory:
            key = Path(directory) / "staging-key.json"
            key.write_text(self.payload()["key_json"])
            key.chmod(0o600)
            payload = self.payload()
            payload.pop("key_json")
            payload["key_file"] = str(key)
            self.assertEqual(self.run_probe(payload)[0]["status"], "PASS")
            link = Path(directory) / "symlink.json"
            link.symlink_to(key)
            self.assertEqual(module.probe({**payload, "key_file": str(link)})["error"], "GOOGLE_SERVICE_ACCOUNT_KEY_FILE_UNSAFE")
            key.chmod(0o644)
            self.assertEqual(module.probe(payload)["error"], "GOOGLE_SERVICE_ACCOUNT_KEY_FILE_UNSAFE")

    def test_real_sdk_refresh_and_transport_with_mock_signer_no_key_or_network(self):
        # Exercise Google's actual constructor, JWT grant and requests adapter;
        # only the signer and HTTP session are doubles. No private key is generated.
        with patch("google.auth.crypt.RSASigner.from_service_account_info") as signer_factory, \
             patch("requests.Session") as session_factory:
            signer_factory.return_value.key_id = "synthetic-key-id"
            signer_factory.return_value.sign.return_value = b"synthetic-signature"
            session = session_factory.return_value.__enter__.return_value
            session.request.return_value = self.response({"access_token": "synthetic-sdk-token", "expires_in": 3600, "token_type": "Bearer"})
            session.get.side_effect = [
                self.response({"id": "synthetic-file", "mimeType": "text/plain", "trashed": False, "parents": ["synthetic-folder"]}),
                self.response({"id": "synthetic-folder", "mimeType": module.FOLDER, "trashed": False})]
            result = module.probe(self.payload())
            self.assertEqual(result["status"], "PASS")
            session.request.assert_called_once()
            self.assertEqual(session.request.call_args.args, ("POST", module.TOKEN_URI))
            self.assertEqual(session.request.call_args.kwargs["timeout"], 15)
            self.assertFalse(session.request.call_args.kwargs["allow_redirects"])
            self.assertNotIn("synthetic-sdk-token", json.dumps(result))

    def test_wrong_identity_token_uri_universe_and_impersonation_rejected_before_sdk(self):
        for field, value in [("client_email", "other@synthetic-project.iam.gserviceaccount.com"),
                             ("project_id", "other-project"), ("token_uri", "https://untrusted.invalid/token"),
                             ("subject", "aldofloresp@gmail.com"), ("universe_domain", "untrusted.invalid")]:
            payload = self.payload()
            info = json.loads(payload["key_json"])
            info[field] = value
            payload["key_json"] = json.dumps(info)
            with patch("google.oauth2.service_account.Credentials.from_service_account_info") as factory:
                result = module.probe(payload)
                self.assertEqual(result["status"], "FAIL")
                factory.assert_not_called()
                self.assertNotIn(value, result.get("error", ""))

    def test_missing_invalid_key_or_file_id_is_safe(self):
        for key in [None, "not-json", json.dumps({"type": "authorized_user"}), "x" * 65537]:
            payload = self.payload()
            payload["key_json"] = key
            self.assertEqual(module.probe(payload)["status"], "FAIL")
        payload = self.payload()
        payload["test_file_id"] = "../private?token=secret"
        self.assertEqual(module.probe(payload)["error"], "GOOGLE_SERVICE_ACCOUNT_FILE_REQUIRED")

    def test_authentication_permissions_and_folder_failures_do_not_leak_or_pass(self):
        for status in [401, 403, 404, 429, 503]:
            result = self.run_probe(status=status)[0]
            self.assertEqual(result, {"status": "FAIL", "error": "GOOGLE_SERVICE_ACCOUNT_DRIVE_HTTP_" + str(status)})
        self.assertEqual(self.run_probe(folder_parent="wrong-folder")[0]["error"], "GOOGLE_SERVICE_ACCOUNT_FOLDER_MISMATCH")
        self.assertEqual(self.run_probe(auth_error=True)[0]["error"], "GOOGLE_SERVICE_ACCOUNT_AUTH_FAILED")
        self.assertEqual(self.run_probe(constructor_error=True)[0]["error"], "GOOGLE_SERVICE_ACCOUNT_CREDENTIALS_INVALID")


if __name__ == "__main__":
    unittest.main()
