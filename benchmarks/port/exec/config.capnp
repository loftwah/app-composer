using W = import "/workerd/workerd.capnp";
const config :W.Config = (services=[
  (name="internet", network=(allow=[])),
  (name="agent", worker=(
    compatibilityDate="2026-10-13",
    modules=[(name="worker.mjs", esModule=embed "worker.mjs"),
             (name="task.mjs", esModule=embed "task.mjs")]
  ))
]);
