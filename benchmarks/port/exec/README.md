# Rehearse a private release manifest

Try a fixed TypeScript task before deciding whether it needs a container. From the repository root with the locked dependencies installed, use Node 26.

```sh
node benchmarks/port/exec/index.mjs preview
node benchmarks/port/exec/index.mjs audit
node benchmarks/port/exec/index.mjs keep
```

Preview prints scope and cost without creating a session. Audit compares both local runners and removes its temporary files. Keep runs the task and writes one private JSON receipt in the current directory. Use the returned full ID in the same directory.

```sh
node benchmarks/port/exec/index.mjs reopen "$ID"
node benchmarks/port/exec/index.mjs replay "$ID"
node benchmarks/port/exec/index.mjs remove "$ID"
```

Reopen reads the receipt. Replay reruns the checked-in task, compares its input source hash and handoff, and leaves the original intact. Remove refuses linked or changed files. A digest identifies bytes. It grants no authority and does not verify who created them.

The [task](task.ts) creates a deterministic 1,048,591-byte binary test pattern and two notes, renames the binary, removes the obsolete note and writes a manifest. The poster is synthetic binary data. The Worker runs the type-stripped task in local workerd with no sockets and an empty internet allowlist. Node uses restricted file access and no child or network permission. Where the macOS sandbox, Git and Python are available, two fixed commands independently read the result. Unsupported hosts skip those commands and report a blocked check. Use only the supplied trusted fixtures. Command selection and Node permissions alone cannot safely sandbox untrusted code.

The SQLite step records the Node files as bytes. Interrupting the first replacement rolls back even the deletion. A retry commits the complete set. A fresh process restores it, then the parent checks every byte and the untouched second tenant. The Worker returns a manifest only. This exercises local recovery without a model, a container or a cloud deployment.

## Why test interruption?

[Port by acoyfellow](https://github.com/acoyfellow/port/tree/37138276ba02d8eb59a52bf57aaefc6a02bd24a1) is the MIT-licensed reference. Its [tiered handoff](https://github.com/acoyfellow/port/blob/37138276ba02d8eb59a52bf57aaefc6a02bd24a1/shapes/tiered-pull-fleet/src/index.ts#L194-L222) decodes files as text and updates the local map before awaiting writes. A failed write could leave that map ahead of the destination. The [shape description](https://github.com/acoyfellow/port/blob/37138276ba02d8eb59a52bf57aaefc6a02bd24a1/shapes/tiered-pull-fleet/shape.ts#L67) also records the missing reverse sync. These are source observations. No upstream service was run here. Keep the isolate option for this bounded task and defer container escalation until a real container passes binary recovery and deletion checks.
