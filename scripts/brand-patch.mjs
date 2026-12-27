// Offline companion for one Brand Studio request. No credentials or service calls.
import {
  realpathSync,
  unlinkSync,
  readFileSync,
  statSync,
  writeFileSync,
  mkdirSync,
  mkdtempSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import build from "../src/lib/build.json" with { type: "json" };
import {
  adminBrandCss,
  approvedMark,
  brandAppearanceReturn,
  brandDefaults,
  normaliseAdminBrandConfig,
  stageBrandAppearanceReturn,
} from "../src/lib/admin-brand-contract.ts";
import { scanSecretMaterial } from "../src/lib/agent-proposal-contract.ts";

const hash = (v) => createHash("sha256").update(v).digest("hex");
const json = (value) => JSON.stringify(value, null, 2) + "\n";
const digest =
  "727b7a10ecd8daed50d4dfb07fc4006213c069820bcca39e000fa29fdd9bd0e5";
const asset =
  "ecbadefaf28866750a7db31e848a50f2023ecac1d6cb6db4a598a04b60cc5992";
const file = "return.json";
const step = {
  id: "reading",
  files: [file],
  risk: "low",
  rationale:
    "Name the workspace and enlarge its text while preserving the original mark and spacing.",
};
function read(path, limit = 8192) {
  const info = statSync(path);
  if (!info.isFile() || info.size > limit)
    throw Error("Supply a small local file.");
  return readFileSync(path);
}

export function renderBrandPreview(draft) {
  const config = normaliseAdminBrandConfig(draft);
  if (
    !isDeepStrictEqual(config, brandDefaults(config.target)) &&
    !isDeepStrictEqual(config, {
      ...brandDefaults(config.target),
      siteName: "Maestro Studio",
      typeScale: "large",
    })
  )
    throw Error("Unsupported identity.");
  const mark = readFileSync(
    new URL("../public" + approvedMark, import.meta.url),
  );
  if (hash(mark) !== asset) throw Error("The approved mark has changed.");
  return `<!doctype html><html lang="en" data-theme="light"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Workspace home · Private prototype</title>
<style>${adminBrandCss(config)}
body{margin:0;background:#f5f5f6;color:#19191c;font:1rem/1.54 system-ui}
main{max-width:46rem;margin:auto}header{display:flex;align-items:center;gap:.75rem;font-weight:700;padding-block:1rem;border-bottom:1px solid #d6d6db}
small{display:block;color:#54545c;font-size:.86rem}h1{line-height:1.12;letter-spacing:-.04em;font-size:clamp(2rem,6vw,3.5rem);margin:2.5rem 0 1.5rem}
details{background:white;border-left:5px solid var(--color-kumo-brand);padding:.5rem 1.25rem;border-radius:4px}
summary{font-weight:650;cursor:pointer;padding:1rem 0}p{margin:0 0 1rem}footer{margin-top:2rem;color:#54545c}
</style><body id="admin-root"><main class="co-overview">
<header><img width="48" height="48" alt="" src="data:image/png;base64,${mark.toString("base64")}"><div>${config.siteName}<small>Private prototype</small></div></header>
<h1>Workspace home</h1><details><summary>Review the appearance</summary>
<p>Open Brand Studio and compare the saved preview on a phone and desktop. Check the name and text size before saving a draft.</p></details>
<footer>${config.footerLabel}</footer></main></body></html>`;
}

export function createBrandPatch(pack, request, atomPath) {
  const start = performance.now();
  const config = normaliseAdminBrandConfig(pack);
  const source = brandAppearanceReturn.parse(request);
  const { base } = source;
  if (
    !isDeepStrictEqual(config, brandDefaults(base.target)) ||
    base.screen !== "overview" ||
    base.build !== build.commit ||
    new URL(base.origin).origin !== base.origin ||
    !base.origin.startsWith("https://") ||
    Object.keys(source.changes).length ||
    scanSecretMaterial(source).length
  )
    throw Error(
      "Use the original Workspace home request and matching default Maestro export.",
    );
  const code = atomPath ? read(atomPath, 32768) : null;
  if (code && hash(code) !== digest)
    throw Error(
      "Unrecognised patch tool. Omit the tool path to use the manual handoff.",
    );
  const folder = realpathSync(mkdtempSync(join(tmpdir(), "maestro-brand-")));
  const put = (name, value) =>
    writeFileSync(join(folder, name), value, { flag: "wx", mode: 0o600 });
  const original = json(source);
  const changes = { siteName: "Maestro Studio", typeScale: "large" };
  const next = { ...source, changes };
  const line = original.split("\n").indexOf('  "changes": {}') + 1;
  const patch =
    [
      "--- a/return.json",
      "+++ b/return.json",
      `@@ -${line},1 +${line},4 @@`,
      '-  "changes": {}',
      ...json(next)
        .split("\n")
        .slice(line - 1, line + 3)
        .map((s) => "+" + s),
    ].join("\n") + "\n";
  mkdirSync(join(folder, "plan"), { mode: 0o700 });
  put("original.json", original);
  put("appearance.json", json(config));
  put("before.html", renderBrandPreview(config));
  put("plan/steps.json", json([step]));
  put("plan/ownership.json", json([{ file, layer: "leaf" }]));
  put("reading.diff", patch);
  const mapping = {
    base,
    transport: code ? "patch-edit" : "manual",
    manifestSHA256:
      "43ab5f8ea56088f4fea8ce9c79db62ad7db02da525e6a7798488e0fc4a23bcf9",
    skillSHA256:
      "bb1573fa724182d70c46787993ea914c8f27cf5d60e574cea80f2cd2d009669c",
    source: hash(original),
    identity: hash(json(config)),
    asset,
    dependencies: "system font, native details, inline Maestro mark",
    plugin: "OpenDesign patch-edit 0.1.0 (MIT)",
    repository:
      "https://github.com/nexu-io/open-design/tree/07258801b9e4ae80553816bb1606af7aa9a63dff",
    runnerSHA256: digest,
    runnerLicence: "Apache-2.0",
    supported: ["siteName", "typeScale"],
    converted: ["typeScale to root CSS size"],
    retained: [
      "density",
      "mark",
      "palette",
      "footerLabel",
      "skin",
      "skinPressure",
    ],
    omitted: ["live workspace data", "private brief", "admin navigation"],
    unsupported: ["custom assets", "prompt injection", "publication"],
  };
  put("mapping.json", json(mapping));
  let transport = "manual";
  if (code) {
    put(file, original);
    put("patch-edit.mts", code);
    const runner = `import {applyPatchForStep} from './patch-edit.mts';
   const result=await applyPatchForStep({cwd:process.cwd(),stepId:'reading',diff:${JSON.stringify(patch)},rationale:${JSON.stringify(step.rationale)}})
   if(result.status!=='completed'||result.filesTouched.join()!=='return.json')process.exitCode=1`;
    try {
      execFileSync(
        process.execPath,
        [
          "--permission",
          "--allow-fs-read=" + folder,
          "--allow-fs-write=" + folder,
          "--input-type=module",
          "-",
        ],
        {
          cwd: folder,
          env: {},
          input: runner,
          timeout: 5000,
          stdio: ["pipe", "ignore", "ignore"],
        },
      );
    } finally {
      unlinkSync(join(folder, "patch-edit.mts"));
    }
    transport = "patch-edit";
  } else put(file, json(next));
  const returned = JSON.parse(read(join(folder, file)));
  if (!isDeepStrictEqual(returned, next))
    throw Error("Unexpected changes. Keep the saved draft.");
  const { candidate } = stageBrandAppearanceReturn(
    returned,
    { target: config.target, draft: config, revision: base.revision },
    build.commit,
    base.origin,
    base,
  );
  const after = renderBrandPreview(candidate);
  put("after.html", after);
  put(
    "result.json",
    json({
      transport,
      source: hash(json(returned)),
      html: hash(after),
      ms: performance.now() - start,
      createdAt: new Date().toISOString(),
      runtime: process.version,
      stage: "ready for private review",
    }),
  );
  return folder;
}

if (import.meta.main) {
  try {
    const [appearance, request, atom] = process.argv.slice(2);
    if (!appearance || !request) throw Error();
    console.log(
      createBrandPatch(
        JSON.parse(read(appearance)),
        JSON.parse(read(request)),
        atom && resolve(atom),
      ),
    );
    console.log(
      atom
        ? "OpenDesign patch applied."
        : "Manual return prepared. OpenDesign was not run.",
      "Compare before.html and after.html, then review return.json in the original Brand Studio browser. Nothing saved online.",
    );
  } catch {
    console.error(
      "No return confirmed. Use the unchanged default Maestro export and matching Workspace home returnTemplate from this build. Omit the optional tool to prepare a manual return. See docs/brand-patch.md.",
    );
    process.exitCode = 1;
  }
}
