import test from 'node:test';
import assert from 'node:assert/strict';
import {sleeveWave} from '../src/lib/sleeve-wave.ts';
function sample(channels,seconds){
 const bytes=Buffer.alloc(44+8000*seconds*channels*2);
 bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
 bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(channels,22);
 bytes.writeUInt32LE(8000,24);bytes.writeUInt32LE(16000*channels,28);bytes.writeUInt16LE(2*channels,32);
 bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(bytes.length-44,40);
 bytes.writeInt16LE(-32768,bytes.length-2);return bytes;
}
test('clip exact PCM frames, including the right channel, and avoid padding',()=>{
 for(const channels of [1,2])for(const seconds of [2,14]){
  const source=sample(channels,seconds);
  const wave=sleeveWave(source),clip=wave.excerpt(100);
  assert.equal(clip.seconds,Math.min(seconds,10));
  assert.equal(clip.peaks.at(-1),1);
  assert.equal(wave.excerpt(-1).start,0);
  assert.equal(sleeveWave(clip.wav).maxStart,0);
  assert.deepEqual(Buffer.from(clip.wav.subarray(44)),source.subarray(44+clip.start*8000*channels*2));
 }
});
test('reject malformed lengths, non-PCM, unsupported rate, hidden trailing data',()=>{
 for(const index of [0,4,8,12,16,20,22,24,28,32,34,36,40]){
   const bytes=sample(2,1);bytes[index]^=127;assert.equal(sleeveWave(bytes),null);
 }
 assert.equal(sleeveWave(Buffer.concat([sample(1,1),Buffer.from('private')])),null);
});
import {openAlbum} from '../src/lib/album-kit.ts';
import {zip} from '../lib/launch-kit/archive.mjs';
test('only reopen a bounded editable design and the selected excerpt',()=>{
 const data={format:'maestro-album/1',title:'Rain',artist:'Test',genre:'Field',seed:3,palette:1,credit:'Local test',recorded:true,offset:2};
 function pack(patch,seconds=10){
  return zip(new Map([['design.json',Buffer.from(JSON.stringify({...data,...patch}))],['excerpt.wav',sample(2,seconds)]]));
 }
 assert.equal(openAlbum(pack({})).offset,2);
 for(const patch of [{seed:.5},{palette:3},{offset:-1},{artist:' '},{credit:''},{title:'x'.repeat(45)},{recorded:false},{format:'unknown'}])assert.throws(()=>openAlbum(pack(patch)));
 assert.throws(()=>openAlbum(pack({},11)));
});
