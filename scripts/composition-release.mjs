import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";

export function mountedCompositionManifest(lock) {
  const manifest = {
    contract: 1,
    apps: lock.apps,
    spec: null,
    serviceNamespace: lock.serviceNamespace,
  };
  if (!/^[a-f0-9]{16}$/.test(manifest.serviceNamespace))
    throw new Error("A reviewed service namespace is required to stage an existing mount.");
  const manifestJson = JSON.stringify(manifest);
  return { id: compositionManifestDigest(manifestJson), manifestJson };
}

export function compositionManifestDigest(manifestJson) {
  return createHash("sha256").update(manifestJson).digest("hex");
}

export async function readCompositionRelease(query, lock) {
  const response = await query(
    "SELECT id,state,manifest_json FROM composer_releases WHERE state='active' OR id=?",
    [lock.id],
  );
  const records = response[0]?.results;
  if (!Array.isArray(records)) throw new Error("The composition release records could not be read.");
  const active = records.filter((record) => record.state === "active");
  if (active.length > 1) throw new Error("More than one composition release is active.");
  const target = records.find((record) => record.id === lock.id);
  if (!target) throw new Error("The reviewed composition has no release record.");
  if (target.state === "rejected") throw new Error("The reviewed composition release was rejected.");
  const manifest = JSON.parse(target.manifest_json);
  if (
    !isDeepStrictEqual(manifest.apps, lock.apps) ||
    manifest.serviceNamespace !== lock.serviceNamespace ||
    (lock.serviceNamespace !== undefined && compositionManifestDigest(target.manifest_json) !== lock.id)
  ) {
    throw new Error("The reviewed composition lock does not match its release record.");
  }
  return { target, current: active[0] ?? null };
}

export async function activateCompositionRelease(query, { target, current }, promotion) {
  // Match the observed immutable manifests and states in the same statement
  // that moves the active flag. If either record changed, update neither.
  const response = await query(
    `WITH eligible AS MATERIALIZED (
      SELECT id FROM composer_releases WHERE id=? AND manifest_json=? AND state=?
        AND (SELECT count(*) FROM composer_releases WHERE state='active')=?
        AND (? IS NULL OR EXISTS (
          SELECT 1 FROM composer_releases WHERE id=? AND state='active' AND manifest_json=?
        ))
        ${promotion ? `AND EXISTS (
          SELECT 1 FROM composer_mount_promotion WHERE slot=1 AND phase='uploading'
            AND claim=? AND source_sha=? AND base_id=? AND target_id=?
        )` : ""}
    )
    UPDATE composer_releases
      SET state=CASE WHEN id=? THEN 'active' ELSE 'superseded' END
      WHERE id IN (?,?) AND EXISTS (SELECT 1 FROM eligible)
    RETURNING id,state`,
    [
      target.id, target.manifest_json, target.state, current ? 1 : 0,
      current?.id ?? null, current?.id ?? null, current?.manifest_json ?? null,
      ...(promotion ? [promotion.claim,promotion.source,current.id,target.id] : []),
      target.id, target.id, current?.id ?? null,
    ],
  );
  if (!response[0]?.results?.some((record) => record.id === target.id && record.state === "active")) {
    throw new Error("The composition release records changed. Reconcile the active record before retrying.");
  }
}

export async function verifyActiveCompositionRecord(origin, target) {
  const response = await fetch(new URL("/api/composition.json", origin), {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
    headers: { "User-Agent": "Mozilla/5.0 (AppComposer verification)" },
  });
  if (!response.ok) throw new Error("The public composition record could not be read back.");
  const payload = await response.json();
  const active = payload.releases?.filter((record) => record.state === "active");
  if (active?.length !== 1 || active[0].id !== target.id || active[0].manifest_json !== target.manifest_json)
    throw new Error("The public active composition differs from the verified release record.");
}
