import {unzip,MAX_PACKAGE} from '../../lib/launch-kit/archive.mjs';
import {sleeveWave} from './sleeve-wave.ts';

export {MAX_PACKAGE};
export function openAlbum(bytes:Uint8Array){
 const files=unzip(bytes);
 const raw=files.get('design.json');
 if(!raw||raw.length>4096)throw Error();
 const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));
 function label(value:unknown,max:number){
  if(typeof value!=='string'||!value.trim()||value.length>max||/[\x00-\x1f]/.test(value))throw Error();
  return value;
 }
 const {palette,seed,offset}=data;
 const sound=files.get('excerpt.wav');
 const wave=sound?sleeveWave(sound):null;
 if(data.format!=='maestro-album/1'||![0,1,2].includes(palette)||!Number.isInteger(seed)||seed<0||seed>99||
   !Number.isFinite(offset)||offset<0||offset>4200||(!sound&&offset!==0)||
   (sound&&(!wave||wave.maxStart!==0))||data.recorded!==!!wave)throw Error();
 return {title:label(data.title,44),artist:label(data.artist,38),genre:label(data.genre,24),
  credit:wave?label(data.credit,160):'',palette,seed,offset,wave};
}
