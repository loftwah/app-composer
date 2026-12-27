import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {revisionPatch} from '../scripts/prepare-mounted-update.mjs';
import {compositionManifestDigest} from '../scripts/composition-release.mjs';

test('a checked revision pair preserves independent settings and excludes evidence and secret files',()=>{
 const read=path=>readFileSync(path,'utf8'),base=JSON.parse(read('composition.lock.json'));
 const {apps}=structuredClone(base);
 apps[1].commit='b'.repeat(40);
 const review={base:base.id,status:'review',target:compositionManifestDigest(JSON.stringify({contract:1,apps,spec:null})),
  sources:apps.map((app,i)=>({...app,installed:base.apps[i].commit,head:app.commit}))};
 const adapters=JSON.parse(read('src/vendor/workbench/sources.json')).apps;
 const blob=id=>readFileSync(adapters.find(row=>row.id===id).copy);
 const build=(overrides={},get=blob)=>revisionPatch({...review,...overrides},read,get,'2026-12-20');
 const patch=build();
 assert.equal(patch.match(/^--- a\//gm).length,6);
 assert.doesNotMatch(patch,/^--- .*?(?:private|device-support|\.env)/m);
 execFileSync('git',['apply','--check','--whitespace=nowarn'],{input:patch});
 assert.throws(()=>build({base:review.target}));
 assert.throws(()=>build({status:'blocked'}));
 assert.throws(()=>build({target:'c'.repeat(64)}));
 assert.throws(()=>build({},()=>Buffer.from('changed')),/adapter/);
});
