import { readFile, writeFile } from "node:fs/promises";

const [sdk, probe] = process.argv.slice(2);
let source = await readFile(sdk, "utf8");
for (const file of ["unkernel.wasm", "virgl.mjs", "virgl.wasm", "kwvk-naga.wasm"]) {
  const pattern = `new URL("./${file}", import.meta.url)`;
  if (source.split(pattern).length !== 2) throw new Error(`Unexpected upstream URL declaration for ${file}`);
  // A Worker module has no browser base URL. The probe explicitly supplies
  // its static kernel and uses no optional GPU assets or network devices.
  source = source.replace(pattern, `new URL("https://unkernel-assets.invalid/${file}")`);
}
await writeFile(sdk, source);

// (module (import "m" "f" (func (result i32))) (func (export "g") (result i32) call 0))
await writeFile(probe, Uint8Array.from([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 127,
  2, 7, 1, 1, 109, 1, 102, 0, 0, 3, 2, 1, 0, 7, 5, 1, 1, 103, 0, 1,
  10, 6, 1, 4, 0, 16, 0, 11,
]));
