import {compositionManifestDigest} from "./composition-release.mjs";
import {randomUUID} from "node:crypto";

// Compare the same revision pair when acquiring the slot and immediately
// before upload. Local locks cannot coordinate two operators.
const matches = `
  (SELECT count(*) FROM composer_releases WHERE state='active')=1
  AND EXISTS (SELECT 1 FROM composer_releases WHERE id=? AND state='active' AND manifest_json=?)
  AND EXISTS (SELECT 1 FROM composer_releases WHERE id=? AND state='staged' AND manifest_json=?)`;
const blocked = () => Error("Mounted release busy or changed. Inspect composer_mount_promotion and the active record before retrying. See docs/source-update-review.md.");

export async function claimMount(query,{current,target},source,resume) {
  if (!current) throw blocked();
  if (current.id === target.id) {
    if (resume) throw blocked();
    return null;
  }
  if ([current,target].some(row=>compositionManifestDigest(row.manifest_json)!==row.id) ||
      target.state !== "staged" || current.state !== "active" || !/^[a-f0-9]{40}$/.test(source)) throw blocked();
  const claim = resume ?? randomUUID();
  const key = [claim,source,current.id,target.id];
  const pair = [current.id,current.manifest_json,target.id,target.manifest_json];
  const owned = "slot=1 AND claim=? AND source_sha=? AND base_id=? AND target_id=?";
  const check = async (sql,values) => {
    const response = await query(sql,values);
    if (response[0]?.results?.length !== 1 || response[0].results[0].claim !== claim) throw blocked();
  };
  const verify = () => check(
    `SELECT claim FROM composer_mount_promotion WHERE ${owned} AND phase='uploading' AND ${matches}`,[...key,...pair]);
  if (resume) await verify();
  else await check(
    `INSERT INTO composer_mount_promotion(slot,claim,source_sha,base_id,target_id,phase)
     SELECT 1,?,?,?,?,'building' WHERE ${matches}
     ON CONFLICT(slot) DO NOTHING RETURNING claim`, [...key,...pair]);
  return {
    claim,source,
    upload: () => check(
      `UPDATE composer_mount_promotion SET phase='uploading'
       WHERE ${owned} AND phase='building' AND ${matches} RETURNING claim`, [...key,...pair]),
    // A failed build can be retried. Once upload starts the provider may
    // have changed production even if the CLI never received a response.
    abandon: () => query(
      `DELETE FROM composer_mount_promotion WHERE ${owned} AND phase='building'`,key),
    finish: () => check(
      `DELETE FROM composer_mount_promotion WHERE ${owned} AND phase='uploading'
       AND EXISTS (SELECT 1 FROM composer_releases WHERE id=? AND state='active' AND manifest_json=?)
       RETURNING claim`, [...key,target.id,target.manifest_json]),
  };
}
