import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {claimMount} from "../scripts/mount-promotion.mjs";
import {compositionManifestDigest, activateCompositionRelease} from "../scripts/composition-release.mjs";

const source = "a".repeat(40);
function setup(t) {
  const db = new DatabaseSync(":memory:");
  t.after(()=>db.close());
  for (const file of ["0001_composer","0059_mount_promotion","0059_mount_promotion"])
    db.exec(readFileSync(new URL("../migrations/"+file+".sql",import.meta.url),"utf8"));
  const query = async (sql,params=[])=>[{results:db.prepare(sql).all(...params)}];
  function release(name,state) {
    const manifest_json = JSON.stringify({name});
    const id = compositionManifestDigest(manifest_json);
    db.prepare("INSERT INTO composer_releases(id,state,manifest_json) VALUES (?,?,?)").run(id,state,manifest_json);
    return {id,manifest_json,state};
  }
  const current = release("current","active");
  const pair = {current,target:release("next","staged")};
  const competing = {current,target:release("other","staged")};
  const slot = ()=>db.prepare("SELECT * FROM composer_mount_promotion").get();
  const active = ()=>db.prepare("SELECT id FROM composer_releases WHERE state='active'").get().id;
  return {db,query,pair,competing,slot,active};
}

test("concurrent operators only admit a single build, upload and activation",async t=>{
  const {query,pair,competing,slot,active}=setup(t);
  let builds=0, uploads=0;
  const run=async proposal=>{
    const owner=await claimMount(query,proposal,source);
    builds++;
    await owner.upload();
    uploads++;
    await activateCompositionRelease(query,proposal,owner);
    await owner.finish();
  };
  const outcomes=await Promise.allSettled([run(pair),run(pair),run(competing)]);
  assert.deepEqual(outcomes.map(o=>o.status),["fulfilled","rejected","rejected"]);
  assert.equal(builds,1);
  assert.equal(uploads,1);
  assert.equal(active(),pair.target.id);
  assert.equal(slot(),undefined);
  await assert.rejects(run(competing),/busy or changed/);
  await assert.rejects(run(pair),/busy or changed/);
  assert.equal(builds,1);
});

test("failed build frees its slot, stale cleanup cannot release another operator",async t=>{
  const {query,pair,competing,slot,active}=setup(t);
  const first=await claimMount(query,pair,source);
  await first.abandon();
  const next=await claimMount(query,competing,source);
  await first.abandon();
  await assert.rejects(first.upload(),/busy or changed/);
  assert.equal(slot().claim,next.claim);
  assert.equal(active(),pair.current.id);
});

test("unconfirmed upload holds the slot through retry and permits exact verification only",async t=>{
  const {query,pair,competing,slot,active}=setup(t);
  const first=await claimMount(query,pair,source);
  await assert.rejects(claimMount(query,pair,source,first.claim),/busy or changed/);
  await first.upload();
  await first.abandon();
  assert.equal(slot().phase,"uploading");
  assert.equal(active(),pair.current.id);
  await assert.rejects(claimMount(query,pair,source),/busy or changed/);
  await assert.rejects(claimMount(query,competing,source,first.claim),/busy or changed/);
  await assert.rejects(claimMount(query,pair,"b".repeat(40),first.claim),/busy or changed/);
  await assert.rejects(first.finish(),/busy or changed/);
  const verified=await claimMount(query,pair,source,first.claim);
  await assert.rejects(verified.upload(),/busy or changed/);
  await activateCompositionRelease(query,pair,verified);
  await verified.finish();
  assert.equal(active(),pair.target.id);
  assert.equal(slot(),undefined);
});

test("a manifest replacement, rejection or lost claim stops the next transition",async t=>{
  const {query,pair,db,active}=setup(t);
  const owner=await claimMount(query,pair,source);
  db.prepare("UPDATE composer_releases SET state='rejected' WHERE id=?").run(pair.target.id);
  await assert.rejects(owner.upload(),/busy or changed/);
  db.prepare("UPDATE composer_releases SET state='staged' WHERE id=?").run(pair.target.id);
  await owner.upload();
  db.exec("DELETE FROM composer_mount_promotion");
  await assert.rejects(activateCompositionRelease(query,pair,owner),/records changed/);
  assert.equal(active(),pair.current.id);
  await assert.rejects(claimMount(query,{...pair,target:{...pair.target,manifest_json:"{}"}},source),/busy or changed/);
});

test("normal same-pin deploy does not need a claim or the new table",async()=>{
  const query=async()=>assert.fail("unexpected provider action");
  const current={id:"current",state:"active"};
  assert.equal(await claimMount(query,{current,target:current},source),null);
  await assert.rejects(claimMount(query,{current,target:current},source,"unrelated"),/busy or changed/);
});
