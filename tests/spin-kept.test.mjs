import {test} from 'node:test';
import assert from 'node:assert/strict';
import {keptDraws} from '../src/browser/spin-kept.mjs';

test('only local shortcuts survive, without control keys, stale links or untrusted destinations', () => {
 const prefix = 'composer-spin-kept:';
 const id = '12345678-aaaa-bbbb-cccc-123456789012';
 const expired = id.replace('aaaa','eeee');
 const map = new Map([
   [prefix+id,JSON.stringify({question:'Dinner?',result:'Soup',until:300,host:'secret',href:'https://example.org'})],
   [prefix+id.replace('aaaa','dddd'),JSON.stringify({question:'Trip?',result:'Pier',until:1e20})],
   [prefix+expired,JSON.stringify({question:'Trip?',result:'Pier',until:100})],
   [prefix+'../', '{}'], ['other','secret'], [prefix+id.replace('aaaa','ffff'),'{'],
 ]);
 const storage = {length:map.size,key:i=>[...map.keys()][i],getItem:key=>map.get(key),removeItem:key=>map.delete(key)};
 assert.deepEqual(keptDraws(storage,100),[{id,question:'Dinner?',result:'Soup',until:300,slots:false}]);
 assert(!map.has(prefix+expired));
 assert(map.has('other'));
});
