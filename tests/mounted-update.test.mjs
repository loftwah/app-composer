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
 assert.equal(patch.match(/^--- a\//gm).length,7);
 const recovery='src/lib/init-pair-recovery.mjs';
 const pair=base.apps.map(app=>app.commit);
 const row=JSON.stringify(pair).replace(',',', ');
 const section=patch.split('--- a/'+recovery+'\n')[1].split('--- a/')[0];
 const added=section.split('\n').filter(line=>line.startsWith('+')&&!line.startsWith('+++'))
  .map(line=>line.slice(1)).join('\n');
 assert.ok(added.includes(row));
 assert.ok(!added.includes(apps[1].commit));
 const prepare=text=>revisionPatch(review,path=>path===recovery?text:read(path),blob,'2026-12-20');
 const again=prepare(added);
 assert.equal(again.match(/^--- a\//gm).length,6);
 assert.ok(!again.includes('--- a/'+recovery));
 const multiline=added.replace(row,JSON.stringify(pair,null,2));
 assert.ok(!prepare(multiline).includes('--- a/'+recovery));
 assert.ok(prepare(added.replace(row,JSON.stringify([pair[0],'c'.repeat(40)]))).includes(row));
 assert.throws(()=>prepare('const pairs = []'),/recovery/);
 assert.throws(()=>prepare(added.replace(row,'dynamicPair()')),/recovery/);
 assert.throws(()=>prepare(added.replace(row,'["bad"]')),/recovery/);
 assert.doesNotMatch(patch,/^--- .*?(?:private|device-support|\.env)/m);
 execFileSync('git',['apply','--check','--whitespace=nowarn'],{input:patch});
 assert.throws(()=>build({base:review.target}));
 assert.throws(()=>build({status:'blocked'}));
 assert.throws(()=>build({target:'c'.repeat(64)}));
 assert.throws(()=>build({},()=>Buffer.from('changed')),/adapter/);
});
