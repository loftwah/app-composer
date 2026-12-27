// Read only the canonical PCM output from Studio's audio trim tool. Copy a
// bounded window of sample data without the original file name or metadata.
export function sleeveWave(bytes:Uint8Array){
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const ascii=(start:number)=>String.fromCharCode(...bytes.slice(start,start+4));
  const u16=(at:number)=>d.getUint16(at,true);
  const u32=(at:number)=>d.getUint32(at,true);
  if(bytes.length<46||ascii(0)!=='RIFF'||ascii(8)!=='WAVE'||ascii(12)!=='fmt '||u32(16)!==16||u16(20)!==1||u16(34)!==16||ascii(36)!=='data')return null;
  const channels=u16(22),rate=u32(24),stride=channels*2;
  if(![1,2].includes(channels)||rate<8000||rate>96000||u32(4)!==bytes.length-8||u32(40)!==bytes.length-44||u32(40)%stride||u16(32)!==stride||u32(28)!==rate*stride)return null;
  const frames=u32(40)/stride;
  if(frames<rate/4)return null;
  const count=Math.min(frames,10*rate);
  function excerpt(time:number){
    const start=Math.min(frames-count,Math.max(0,Math.round((Number.isFinite(time)?time:0)*rate)));
    const wav=new Uint8Array(44+count*stride);
    wav.set(bytes.subarray(0,44));
    wav.set(bytes.subarray(44+start*stride,44+(start+count)*stride),44);
    const header=new DataView(wav.buffer);
    header.setUint32(4,wav.length-8,true);
    header.setUint32(40,wav.length-44,true);
    const peaks=Array<number>(240).fill(0);
    for(let n=0;n<count;n++){
      const bin=Math.floor(n*peaks.length/count);
      for(let j=0;j<channels;j++)peaks[bin]=Math.max(peaks[bin],Math.abs(header.getInt16(44+n*stride+2*j,true))/32768);
    }
    return {wav,peaks,start:start/rate,seconds:count/rate};
  }
  return {excerpt,maxStart:(frames-count)/rate};
}
