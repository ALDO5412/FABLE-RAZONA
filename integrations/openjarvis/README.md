# OpenJarvis isolated integration — validation only

Status: **VALIDATION_PENDING**; **READY_FOR_CASES=false**.

Upstream: https://github.com/open-jarvis/OpenJarvis

This is an opt-in loopback-only adapter for **synthetic prompts**. It is not a production integration, does not install OpenJarvis, and must not access case files, documents, databases, cloud secrets, privileged tools or external networks.

## Offline tests

```bash
cd integrations/openjarvis
python -m unittest -v test_adapter.py
```

## Explicit synthetic smoke test (only after reviewing local server)

Start a locally isolated OpenJarvis API according to upstream documentation. Verify that it is bound to loopback, uses a test model and has no access to production resources.

```bash
export FABLE_OPENJARVIS_ENABLED=true
export FABLE_OPENJARVIS_SYNTHETIC_ONLY=true
export FABLE_OPENJARVIS_MODEL=<configured-local-model-id>
python -c 'from adapter import run_synthetic; print(run_synthetic("SYNTHETIC_TEST: say hello"))'
```

Do not enable in CI against a real server. The bridge does not provide robust PII/DLP screening; the synthetic marker is only a preliminary gate, not authorization to transmit any sensitive material.

## Required before further integration

- Pin and review upstream release/commit and transitive dependencies.
- Threat-model execution, filesystem/network permissions and prompt injection.
- Add server-side authorization, audit trail, redaction and robust data classification.
- Verify OpenJarvis response schema and configured model against actual local runtime.
- Record test evidence and obtain explicit human approval before expanding scope.

**No merge, no deployment, no real cases.**
