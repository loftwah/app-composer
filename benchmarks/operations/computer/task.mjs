// Imported directly by Node and bundled as source for a fresh Codemode isolate.
// Only the harness can select the fixed source and directory.
export default async function task(input) {
  const fs = await import("node:fs/promises");
  const { root, operation, expected, source } = input;
  const file = root + "/report.json";
  const bytes = root + "/digest.bin";
  if (operation === "initialise") {
    await fs.writeFile(root + "/suite.json", source);
    await fs.writeFile(file, JSON.stringify({ revision: 0 }));
    return "ready";
  }
  const current = JSON.parse(await fs.readFile(file, "utf8"));
  if (operation === "export") {
    const data = await fs.readFile(bytes);
    const binary =
      data instanceof Uint8Array
        ? data
        : new Uint8Array(await new Response(data).arrayBuffer());
    return {
      current,
      document: await fs.readFile(file, "utf8"),
      source: await fs.readFile(root + "/suite.json", "utf8"),
      binary: [...binary],
    };
  }
  if (operation !== "edit") throw Error("Unknown operation");
  if (current.revision !== expected) return "conflict";
  const text = await fs.readFile(root + "/suite.json", "utf8");
  const suite = JSON.parse(text);
  const next = {
    revision: expected + 1,
    job: input.job,
    sourceHash: input.sourceHash,
    id: suite.id,
    description: suite.description,
    checks: suite.checks.map(({ module, id }) => module + "::" + id),
  };
  const document = JSON.stringify(next);
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(document)),
  );
  await fs.writeFile(bytes, digest);
  await fs.writeFile(file, document);
  return "saved";
}
