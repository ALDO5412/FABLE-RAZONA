# Isolated candidate only. Build from repository root.
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 D06_BIND_HOST=127.0.0.1
WORKDIR /app
COPY plugin-candidate/runtime/fable_runtime /app/fable_runtime
COPY plugin-candidate/runtime/policy.json /app/policy.json
USER 65532:65532
CMD ["python", "-m", "fable_runtime.mediation", "--serve"]
