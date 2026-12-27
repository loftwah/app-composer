// Only a pinned mount promotion enters this path. Keep the existing D1 claim
// through every write, even when a provider response is lost.
import { createHash } from "node:crypto";
import { deployment, servingMount } from "./mount-recovery.mjs";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const uncertain = () =>
  Error(
    "Cannot attribute the Worker rehearsal. Keep the promotion on hold and inspect the version and deployment history.",
  );
const traffic = (message, ...versions) => ({
  strategy: "percentage",
  annotations: { "workers/message": message },
  versions: versions.map((version_id, index) => ({
    version_id,
    percentage: index ? 0 : 100,
  })),
});

export async function versionList(config, token) {
  const response = await fetch(
    "https://api.cloudflare.com/client/v4/accounts/" +
      config.account_id +
      "/workers/scripts/" +
      config.name +
      "/versions?per_page=10",
    {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) throw uncertain();
  const data = await response.json();
  if (!data.success || !Array.isArray(data.result?.items)) throw uncertain();
  return data.result.items;
}

export function rehearsalFetch(worker, version, request = fetch) {
  if (!/^[a-z][a-z0-9-]*$/.test(worker) || !uuid.test(version))
    throw uncertain();
  return (url, init) => {
    const headers = new Headers(init?.headers);
    headers.set(
      "Cloudflare-Workers-Version-Overrides",
      worker + '="' + version + '"',
    );
    return request(url, {
      ...init,
      headers,
      redirect: "manual",
      cache: "no-store",
    });
  };
}

function rehearsalMessage(source, claim) {
  if (!uuid.test(claim)) throw uncertain();
  // The public provider annotation is bound to this claim without disclosing it.
  const tag = createHash("sha256").update(claim).digest("hex").slice(0, 24);
  return "App Composer rehearsal " + source + " " + tag;
}

function verifySplit([row, prior], before, candidate, message, expectedId) {
  servingMount([prior], before.sha, before);
  const split = traffic(message, before.version, candidate);
  if (
    !uuid.test(row?.id) ||
    row.id === before.id ||
    (expectedId && row.id !== expectedId) ||
    row.strategy !== split.strategy ||
    row.annotations?.["workers/message"] !== message ||
    !Array.isArray(row.versions) ||
    row.versions.length !== 2 ||
    !split.versions.every((expected) =>
      row.versions.some(
        (actual) =>
          actual.version_id === expected.version_id &&
          actual.percentage === expected.percentage,
      ),
    )
  )
    throw uncertain();
  return row.id;
}

// A resumed release must prove that this claim rehearsed the serving version.
// A full deployment with the same Git SHA could have different bindings.
export function servingStage(rows, source, claim, observed) {
  const current = servingMount(rows, source, observed);
  const before = deployment(rows[2]);
  if (
    before.sha === source ||
    current.version === before.version ||
    current.id === before.id ||
    current.id === rows[1]?.id
  )
    throw uncertain();
  verifySplit(
    rows.slice(1),
    before,
    current.version,
    rehearsalMessage(source, claim),
  );
  return current;
}

// Providers ignore an override outside the current deployment. The two
// sources must be distinguishable and each probe must check its actual pins.
export async function stageMount({
  before,
  source,
  claim,
  worker,
  upload,
  list,
  read,
  deploy,
  verifyClaim,
  guard,
  verifyBase,
  probe,
}) {
  if (before.sha === source || !/^[a-f0-9]{40}$/.test(source))
    throw uncertain();
  const message = rehearsalMessage(source, claim);
  const checkBase = (rows) => servingMount(rows, before.sha, before);
  await verifyClaim();
  checkBase(await read());
  guard();
  // Measure only fixed labels. Provider arguments and responses stay private.
  const timings = {};
  async function measure(label, run) {
    const start = performance.now();
    await run();
    timings[label] = Math.round(performance.now() - start);
  }
  await measure("version", () => upload(message));
  // Never infer the version from list order or a human-readable CLI transcript.
  const matches = (await list()).filter(
    (row) => row.annotations?.["workers/message"] === message,
  );
  if (
    matches.length !== 1 ||
    !uuid.test(matches[0].id) ||
    matches[0].id === before.version
  )
    throw uncertain();
  const candidate = matches[0].id;
  const request = rehearsalFetch(worker, candidate);
  const split = traffic(message, before.version, candidate);
  let stageId;
  function checkStage(rows) {
    stageId = verifySplit(rows, before, candidate, message, stageId);
  }
  const restore = async (serving) => {
    await verifyClaim();
    const rows = await read();
    if (serving) {
      servingMount(rows, source, serving);
      checkStage(rows.slice(1));
    } else checkStage(rows);
    await deploy(traffic("App Composer " + before.sha, before.version));
    const restored = servingMount(await read(), before.sha);
    if (restored.version !== before.version || restored.id === before.id)
      throw uncertain();
    await verifyBase();
  };
  await verifyClaim();
  checkBase(await read());
  guard();
  await measure("split", () => deploy(split));
  checkStage(await read());
  try {
    await measure("candidate", () => probe(request));
    await measure("base", verifyBase);
    await verifyClaim();
    checkStage(await read());
    guard();
  } catch (failure) {
    // Never remove an unrecognised split or overwrite another deployment.
    await restore();
    throw failure;
  }
  // Do not retry an ambiguous traffic write. The claim remains occupied and
  // the operator can reconcile the provider's actual state with D1.
  await measure("activation", () =>
    deploy(traffic("App Composer " + source, candidate)),
  );
  const rows = await read();
  checkStage(rows.slice(1));
  const serving = servingMount(rows, source);
  if (
    serving.version !== candidate ||
    serving.id === stageId ||
    serving.id === before.id
  )
    throw uncertain();
  return { serving, timings, restore: () => restore(serving) };
}
