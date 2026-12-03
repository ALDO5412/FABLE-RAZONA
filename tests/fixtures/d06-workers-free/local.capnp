using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "entry", worker = (
      modules = [(name = "caller.mjs", esModule = embed "caller.mjs")],
      compatibilityDate = "2026-12-03",
      bindings = [(name = "TEST_D06", service = "d06")]
    )),
    (name = "d06", worker = (
      compatibilityDate = "2026-12-03",
      compatibilityFlags = ["python_workers", "disable_python_external_sdk"],
      modules = [
        (name = "d06_worker.py", pythonModule = embed "d06_worker.py"),
        (name = "fable_runtime/__init__.py", pythonModule = embed "fable_runtime/__init__.py"),
        (name = "fable_runtime/core.py", pythonModule = embed "fable_runtime/core.py"),
        (name = "fable_runtime/mediation.py", pythonModule = embed "fable_runtime/mediation.py"),
        (name = "fable_runtime/_d06_policy.py", pythonModule = embed "fable_runtime/_d06_policy.py")
      ],
      bindings = [
        (name = "D06_BRIDGE_TOKEN", text = "TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT"),
        (name = "D06_SIGNING_KEY", text = "SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS")
      ]
    ))
  ],
  sockets = [(name = "local", address = "127.0.0.1:8891", http = (), service = "entry")]
);
