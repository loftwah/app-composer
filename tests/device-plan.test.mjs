import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {configurationPlan} from '../scripts/app-configuration.mjs';
import {validateSpec,handoff} from '../src/lib/spec.mjs';
import {validateDeviceSupport,deviceSummary,deviceFilterTokens,releaseDeviceSupport} from '../src/lib/device-support.mjs';
const read=file=>JSON.parse(readFileSync(new URL(file,import.meta.url)));
const source=read('./fixtures/injection/baseline-spec.json');
const lock=read('../composition.lock.json');
test('device intent survives a portable plan without inventing support or writing remote settings',()=>{
 for(const deviceTarget of ['mobile','desktop','both']){
  const spec=validateSpec({...source,deviceTarget});
  const plan=configurationPlan(JSON.parse(JSON.stringify(spec)),lock.apps);
  assert.equal(plan.length,2);
  for(const app of plan) {
   const support=validateDeviceSupport(app.deviceSupport);
   assert.equal(support.target,deviceTarget);
   assert.equal(deviceFilterTokens(support),'unknown');
   assert(!Object.hasOwn(app.configuration,'deviceSupport'));
  }
  assert(handoff(spec).includes('deviceSupport.target to "'+deviceTarget+'"'));
 }
 assert.throws(()=>validateSpec({...source,deviceTarget:'phone-ish'}));
});
test('allow mobile viewing and desktop editing without claiming phone editing',()=>{
 const support={version:1,target:'both',activities:{
  view:{phone:{status:'supported'}},
  edit:{phone:{status:'unsupported',note:'Save the link for a desktop.'},desktop:{status:'supported'}}
 }};
 assert.equal(deviceSummary(support),'View on mobile. Edit on desktop.');
 assert.equal(deviceFilterTokens(support),'unknown');
 const record={id:'example',revision:'a'.repeat(40),support};
 assert.equal(deviceFilterTokens(releaseDeviceSupport(record.id,record.revision,undefined,{version:1,releases:[record,record]})),'unknown');
});
test('release evidence requires a revision string even before a release pin is supplied',()=>{
 const revision='a'.repeat(40);
 const declaration=value=>({version:1,target:'mobile',activities:{core:{phone:{
  status:'supported',evidence:{revision:value,checked:'2026-12-01',method:'browser-emulation',journey:'Open the app'}
 }}}});
 assert.throws(()=>validateDeviceSupport(declaration([revision])), /release evidence/);
 assert.equal(validateDeviceSupport(declaration(revision)).activities.core.phone.evidence.revision,revision);
});
