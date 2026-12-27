import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validateManifest} from '../scripts/contracts.mjs';
import source from '../lib/dock-drop/source.json' with {type:'json'};
import manifest from '../lib/dock-drop/app.manifest.json' with {type:'json'};

test('Init uses two playable routes from the reviewed Dock Drop manifest',()=>{
  assert.equal(createHash('sha256').update(readFileSync(source.manifestFile)).digest('hex'),source.manifestFileSha256);
  assert.equal(manifest.repository,source.repository);
  validateManifest(manifest);
  assert.notEqual(manifest.presets.sunset.pace,manifest.presets.polar.pace);
  for(const route of Object.values(manifest.presets)){
    assert.deepEqual(Object.keys(route).sort(),Object.keys(manifest.configuration).sort());
    for(const [key,field] of Object.entries(manifest.configuration)){
      assert.equal(manifest.presets.sunset[key],field.default);
      assert.ok(field.options?field.options.includes(route[key]):route[key].trim()&&route[key].length<=field.maxLength);
    }
  }
  for(const other of [{id:'hello'},{runtime:'cloudflare-worker'}]){
    assert.throws(()=>validateManifest({...manifest,...other}),/Unsupported configuration field/);
  }
});
