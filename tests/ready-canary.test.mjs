import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {exercise, switchRecipe} from '../scripts/ready-canary.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(),'recipe-channel-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  return root;
}

test('an independent channel can publish and restore exact bytes, rejecting changed archives and private fields', t=>{
  const root = fixture(t);
  function store(data) {
    const sha256 = createHash('sha256').update(data).digest('hex');
    writeFileSync(join(root,sha256+'.tgz'),data);
    return {source:data.repeat(40),sha256};
  }
  const first = store('a'), second = store('b');
  const read = ()=>JSON.parse(readFileSync(join(root,'active.json'),'utf8'));
  switchRecipe(root,{...first,privateState:'do not publish'});
  const saved = read();
  assert.deepEqual(saved,{...first,archive:first.sha256+'.tgz'});
  switchRecipe(root,second);
  assert.equal(read().sha256,second.sha256);
  switchRecipe(root,saved);
  assert.deepEqual(read(),saved);
  writeFileSync(join(root,second.sha256+'.tgz'),'changed');
  assert.throws(()=>switchRecipe(root,second),/checksum/);
  assert.throws(()=>switchRecipe(root,{...first,sha256:'../unsafe'}),/reviewed/);
  assert.deepEqual(read(),saved);
});

const ok = {ready:true,recognisesWrangler:true,checks:['agent','github','cloudflare','https'].map(id=>({id,state:'verified'}))};
const broken = {ready:false,recognisesWrangler:false,checks:ok.checks.map(c=>c.id==='cloudflare'?
  {...c,state:'action_required',recovery:'agent-setup'}:c)};

test('only the deployment tools failure followed by a fresh recovery passes', async()=>{
  for (const [trial,last,status] of [
    [broken,ok,'detected-and-recovered'],
    [broken,broken,'restored-unverified'],
    [ok,null,'unexpected-trial-restored-unverified'],
    [{...broken,recognisesWrangler:true},null,'unexpected-trial-restored-unverified'],
    [{...broken,checks:broken.checks.map(c=>c.id==='cloudflare'?{...c,state:'failed',recovery:'agent-retry'}:c)},null,'unexpected-trial-restored-unverified'],
  ]) {
    const selected = [], answers = [ok,trial,last].filter(Boolean);
    const receipt = await exercise(pin=>selected.push(pin),async pin=>{
      assert.deepEqual(pin,selected.at(-1));
      return answers.shift();
    });
    assert.equal(answers.length,0);
    assert.equal(receipt.status,status);
    assert.equal(receipt.checksRun,last ? 12 : 8);
    assert.equal(selected.length,3);
    assert.deepEqual(selected[0],selected[2]);
    assert.notEqual(selected[0].sha256,selected[1].sha256);
  }
});

test('no injection on a stale baseline and rollback on a thrown trial',async()=>{
  const pins=[];
  const select=pin=>pins.push(pin.sha256);
  assert.equal((await exercise(select,async()=>broken)).status,'baseline-unavailable');
  assert.equal(pins.length,1);
  pins.length=0;
  await assert.rejects(exercise(select,async()=>{
    if (pins.length===2) throw Error('interrupted');
    return ok;
  }),/interrupted/);
  assert.equal(pins.length,3);
  assert.equal(pins[0],pins[2]);
});

test('the CLI refuses to reuse a channel and keeps private errors out of output', t=>{
  const root = fixture(t);
  const script = new URL('../scripts/ready-canary.mjs',import.meta.url);
  assert.throws(()=>execFileSync(process.execPath,[fileURLToPath(script),'--exercise',root,root,root],
    {env:{HELLO_ACCOUNT_ID:'e'.repeat(32)},stdio:'pipe'}),error=>{
    assert.equal(error.status,1);
    assert.equal(error.stdout.length,0);
    assert.match(error.stderr.toString(),/^Canary stopped/);
    assert.ok(!error.stderr.toString().includes(root));
    return true;
  });
});
