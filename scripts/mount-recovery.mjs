import {verifyLive} from "./verify-live.mjs";
import {verifyActiveCompositionRecord} from "./composition-release.mjs";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const uncertain = () => Error("Cannot attribute the serving Worker to this promotion. Hold the claim and inspect deployment history.");

export function deployment(row) {
  const version = row?.versions?.[0];
  const match = /^App Composer ([a-f0-9]{40})$/.exec(row?.annotations?.["workers/message"]);
  if (!match || !uuid.test(row.id) || row.strategy !== "percentage" ||
      row.versions.length !== 1 || version?.percentage !== 100 || !uuid.test(version.version_id))
    throw uncertain();
  return {id:row.id, version:version.version_id, sha:match[1]};
}

// A repeated source SHA can denote a different deployment with different
// bindings. Pin the provider view across the live verification window.
export function servingMount(rows, source, observed) {
  const current = deployment(rows[0]);
  if (current.sha !== source || (observed &&
      (current.id !== observed.id || current.version !== observed.version))) throw uncertain();
  return current;
}

export async function history(config, token) {
  const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" +
    config.account_id + "/workers/scripts/" + config.name + "/deployments", {
    headers:{Authorization:"Bearer "+token}, redirect:"error", cache:"no-store", signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw uncertain();
  const data = await response.json();
  if (!data.success || !data.result?.deployments?.length) throw uncertain();
  return data.result.deployments;
}

// Only reverse a confirmed upload while the same two manifests and claim
// still own the slot. Never infer a change of traffic from the D1 flag.
export async function restoreMount({before, source, read, verifyClaim, restore, verify}) {
  await verifyClaim();
  const [candidate,previous] = await read();
  const current = deployment(candidate);
  const prior = deployment(previous);
  if (current.sha !== source || current.version === before.version || current.id === before.id ||
      prior.id !== before.id || prior.version !== before.version || prior.sha !== before.sha)
    throw uncertain();
  await restore({
    strategy:"percentage", versions:[{version_id:before.version, percentage:100}],
    annotations:{"workers/message":"App Composer "+before.sha},
  });
  const restored = deployment((await read())[0]);
  if (restored.version !== before.version || restored.sha !== before.sha) throw uncertain();
  await verify();
}

export async function verifyBase(before, current, origin, alias) {
  await verifyLive(before.sha, JSON.parse(current.manifest_json), origin, alias);
  await verifyActiveCompositionRecord(origin,current);
}
