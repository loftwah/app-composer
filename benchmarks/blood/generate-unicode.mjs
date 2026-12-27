// Build-time data only. The native executable has no Node or ICU dependency.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const digests = {
  UnicodeData:
    "2e1efc1dcb59c575eedf5ccae60f95229f706ee6d031835247d843c11d96470c",
  DerivedCoreProperties:
    "24c7fed1195c482faaefd5c1e7eb821c5ee1fb6de07ecdbaa64b56a99da22c08",
  DerivedNormalizationProps:
    "71fd6a206a2c0cdd41feb6b7f656aa31091db45e9cedc926985d718397f9e488",
  SpecialCasing:
    "efc25faf19de21b92c1194c111c932e03d2a5eaf18194e33f1156e96de4c9588",
};
const rows = (name) => {
  const data = readFileSync(join(process.argv[2], name + ".txt"), "utf8");
  assert.equal(createHash("sha256").update(data).digest("hex"), digests[name]);
  return data
    .split("\n")
    .map((s) => s.split("#")[0].trim())
    .filter(Boolean)
    .map((s) => s.split(";").map((x) => x.trim()));
};
const hex = (x) => Number.parseInt(x, 16);
function property(file, name) {
  const values = new Set();
  for (const [range, prop] of rows(file)) {
    if (prop !== name) continue;
    const [lo, hi = lo] = range.split("..").map(hex);
    for (let i = lo; i <= hi; i++) values.add(i);
  }
  return values;
}
const exclude = property(
  "DerivedNormalizationProps",
  "Full_Composition_Exclusion",
);
const base = 2 ** 21;
const tables = {
  DECOMP: [],
  PAIR: [],
  CLASS: [],
  LOWER: [],
  CASED: [],
  IGNORED: [],
};
for (const row of rows("UnicodeData")) {
  const cp = hex(row[0]);
  if (+row[3]) tables.CLASS.push([cp, +row[3]]);
  if (row[13]) tables.LOWER.push([cp, hex(row[13])]);
  if (!row[5] || row[5].startsWith("<")) continue;
  const parts = row[5].split(" ").map(hex);
  assert.ok(parts.length <= 2);
  const [a, b = 0] = parts;
  tables.DECOMP.push([cp, a * base + b]);
  if (b && !exclude.has(cp)) tables.PAIR.push([a * base + b, cp]);
}
// In en-AU the only exceptional lowercase mappings are dotted I and final sigma.
const special = rows("SpecialCasing").filter(
  (r) => (!r[4] && r[1].includes(" ")) || r[4] === "Final_Sigma",
);
assert.deepEqual(
  special.map((r) => r.slice(0, 2)),
  [
    ["0130", "0069 0307"],
    ["03A3", "03C2"],
  ],
);
for (const [table, name] of [
  ["CASED", "Cased"],
  ["IGNORED", "Case_Ignorable"],
]) {
  for (const cp of property("DerivedCoreProperties", name))
    tables[table].push([cp, 1]);
}
let source =
  "// Generated from Unicode 17.0.0. See UNICODE-LICENSE.txt.\nnamespace spin\n";
for (const [name, entries] of Object.entries(tables)) {
  const bytes = Buffer.alloc(entries.length * 16);
  entries
    .sort(([a], [b]) => a - b)
    .forEach(([key, value], i) => {
      if (i) assert.ok(entries[i - 1][0] < key);
      bytes.writeBigUInt64LE(BigInt(key), 16 * i);
      bytes.writeBigUInt64LE(BigInt(value), 16 * i + 8);
    });
  source +=
    "const " +
    name +
    ": [u8; " +
    bytes.length +
    '] = b"' +
    bytes.toString("hex").replace(/../g, (x) => "\\x" + x) +
    '"\n';
}
writeFileSync("table.blood", source);
