import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fixture, verify } from "./golden.mjs";
import { replay } from "./replay.ts";

const cases = verify();
console.log(
  JSON.stringify({
    node: process.version,
    cases,
    fixture,
    score: replay(fixture),
  }),
);
const binary = resolve(
  process.env.WORKERD ??
    "node_modules/.pnpm/workerd@1.20261208.1/node_modules/workerd/bin/workerd",
);
const source = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
// Independent ABI control, (module (func (export "add") (param i32 i32)
// (result i32) local.get 0 local.get 1 i32.add)). No compiler claim.
const control = Buffer.from(
  "0061736d0100000001070160027f7f017f030201000707010361646400000a09010700200020016a0b",
  "hex",
);
const dir = mkdtempSync(join(tmpdir(), "spin-tally-"));
try {
  const write = (name, content) => writeFileSync(join(dir, name), content);
  write("control.wasm", control);
  write("protocol.mjs", source("../../src/lib/spin-protocol.mjs"));
  write("golden.mjs", source("golden.mjs"));
  write(
    "replay.mjs",
    stripTypeScriptTypes(source("replay.ts")).replace(
      "../../src/lib/spin-protocol.mjs",
      "./protocol.mjs",
    ),
  );
  write(
    "test.mjs",
    `
    import { verify } from "./golden.mjs";
    import control from "./control.wasm";
    export default {test() {
      if (verify() !== ${cases}) throw Error("Case count differs");
      const {add} = new WebAssembly.Instance(control).exports;
      if (add(12, 30) !== 42) throw Error("Wasm control failed");
    }};
  `,
  );
  write(
    "worker.capnp",
    `using Workerd = import "/workerd/workerd.capnp";
    const config :Workerd.Config = (services = [(name = "spin", worker = (
      compatibilityDate = "2026-11-01",
      modules = [
        (name = "test.mjs", esModule = embed "test.mjs"),
        (name = "golden.mjs", esModule = embed "golden.mjs"),
        (name = "protocol.mjs", esModule = embed "protocol.mjs"),
        (name = "replay.ts", esModule = embed "replay.mjs"),
        (name = "control.wasm", wasm = embed "control.wasm")
      ]
    ))]);`,
  );
  const invoke = (...args) =>
    execFileSync(binary, args, {
      cwd: dir,
      env: { ...process.env, PWD: dir },
      stdio: "inherit",
      timeout: 15000,
    });
  invoke("--version");
  invoke("test", "worker.capnp");
  console.log(
    JSON.stringify({
      workerdCases: cases,
      controlBytes: control.length,
      controlSum: 42,
      blood: null,
    }),
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
