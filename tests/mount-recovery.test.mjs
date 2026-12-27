import {test} from "node:test";
import assert from "node:assert/strict";
import {deployment,restoreMount,servingMount} from "../scripts/mount-recovery.mjs";

const uuid = n => "00000000-0000-0000-0000-00000000000"+n;
const row = (n,sha) => ({id:uuid(n),strategy:"percentage",annotations:{"workers/message":"App Composer "+sha.repeat(40)},
  versions:[{version_id:uuid(n+1),percentage:100}]});
const base=row(1,"a"), live=row(3,"b"), other=row(5,"c");
function rehearsal() {
  let rows=[live,base];
  const events=[];
  const options={source:"b".repeat(40),before:deployment(base),
    read:async()=>rows,verifyClaim:async()=>events.push("owned"),
    restore:async body=>{
      assert.deepEqual(body.versions,base.versions);
      assert.deepEqual(body.annotations,base.annotations);
      events.push("restore");
      rows=[{...base,id:uuid(7)},...rows];
    },
    verify:async()=>events.push("verified")};
  return {options,events};
}
test("failed candidate restores only the immediately previous verified version", async()=>{
  const {options,events}=rehearsal();
  await restoreMount(options);
  assert.deepEqual(events,["owned","restore","verified"]);
});
test("third-party deployment, traffic split, wrong base and a lost claim cannot trigger restoration",async()=>{
  for(const rows of [[other,base],[live,other,base],[{...live,versions:[...live.versions,...other.versions]},base],
      [{...live,versions:[{version_id:uuid(4),percentage:90}]},base],[live],[]]){
    const {options,events}=rehearsal();
    await assert.rejects(restoreMount({...options,read:async()=>rows}),/Cannot attribute/);
    assert.deepEqual(events,["owned"]);
  }
  const {options,events}=rehearsal();
  await assert.rejects(restoreMount({...options,verifyClaim:async()=>{throw Error("lost");}}),/lost/);
  assert.deepEqual(events,[]);
});
test("unconfirmed restoration never reports success or retries",async()=>{
  const {options,events}=rehearsal();
  await assert.rejects(restoreMount({...options,read:async()=>[live,base]}),/Cannot attribute/);
  assert.deepEqual(events,["owned","restore"]);
});

test("a matching edge response cannot excuse different provider traffic",()=>{
  const source="b".repeat(40);
  const first=servingMount([live], source);
  assert.deepEqual(servingMount([live],source,first),first);
  for(const candidate of [other, {...live,id:other.id}, {...live,versions:other.versions},
      {...live,versions:[...live.versions,...other.versions]}]) {
    assert.throws(()=>servingMount([candidate],source,first),/Cannot attribute/);
  }
  assert.throws(()=>servingMount([other],source),/Cannot attribute/);
});
