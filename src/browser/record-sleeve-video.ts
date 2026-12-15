import { inks,sleeve,type Sleeve } from './record-sleeve.ts';

export function videoFormat(){
 if(typeof MediaRecorder==='undefined'||typeof HTMLCanvasElement.prototype.captureStream!=='function'||typeof AudioContext==='undefined')return '';
 return ['video/mp4;codecs=avc1.420034,mp4a.40.2','video/webm;codecs=vp8,opus','video/mp4'].find(type=>MediaRecorder.isTypeSupported(type))??'';
}

// A separate, inaudible graph feeds the original excerpt to the recorder.
// The same audio clock drives the progress cursor and the highlighted ridges.
export async function makeTeaser(data:Sleeve,wav:Uint8Array,credit:string,signal:AbortSignal,progress:(n:number)=>void){
 const mimeType=videoFormat();
 const context=new AudioContext();
 const canvas=document.createElement('canvas');
 canvas.width=1080;canvas.height=1920;
 const c=canvas.getContext('2d')!;
 const base=document.createElement('canvas');
 let frame=0,timer=0;
 let stream:MediaStream|undefined,recorder:MediaRecorder|undefined;
 try{
  await context.resume();
  signal.throwIfAborted();
  const buffer=await context.decodeAudioData(wav.slice().buffer);
  signal.throwIfAborted();
  sleeve(base,data,true);
  const [paper,accent,ink]=inks[data.palette];
  const peaks=data.peaks!;
  const loudest=Math.max(.001,...peaks);
  const lines=credit.match(/.{1,48}(?:\s+|$)|.{1,48}/gu)??[];
  function draw(fraction:number){
    c.drawImage(base,0,0);
    const x=65+950*fraction;
    c.save();
    c.beginPath();c.rect(65,592,950,853);c.clip();
    const light=c.createLinearGradient(x-156,0,x+2,0);
    light.addColorStop(0,'transparent');light.addColorStop(1,accent);
    c.globalCompositeOperation='screen';
    c.globalAlpha=.36;
    c.fillStyle=light;c.fillRect(x-156,590,158,860);
    c.globalAlpha=.9;
    c.fillStyle=ink;c.fillRect(x,590,2,860);
    c.restore();
    c.fillStyle=paper;c.fillRect(65,1316,950,127);
    const at=fraction*(peaks.length-1);
    const part=at-Math.floor(at);
    const level=(peaks[Math.floor(at)]*(1-part)+peaks[Math.ceil(at)]*part)/loudest;
    c.strokeStyle=ink;
    c.lineWidth=3;
    c.beginPath();c.arc(x,1379,12+43*level,0,Math.PI*2);c.stroke();
    for(let i=0;i<peaks.length;i++){
      c.fillStyle=i/peaks.length<fraction?accent:ink;
      const h=2+peaks[i]*105/loudest;
      c.fillRect(65+i*950/peaks.length,1379-h/2,2.7,h);
    }
    c.fillStyle=ink;c.font='bold 26px Space,sans-serif';
    lines.forEach((text,i)=>c.fillText(text.trim(),65,1562+34*i,944));
  }
  draw(0);
  const node=context.createBufferSource();
  const output=context.createMediaStreamDestination();
  node.buffer=buffer;node.connect(output);
  stream=canvas.captureStream(30);
  stream.addTrack(output.stream.getAudioTracks()[0]);
  const media=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5_000_000,audioBitsPerSecond:160000});
  recorder=media;
  const parts:Blob[]=[];
  await new Promise<void>((resolve,reject)=>{
    const fail=()=>reject(Error('Unable to finish video'));
    signal.addEventListener('abort',fail,{once:true});
    media.onerror=fail;
    media.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    media.onstop=()=>parts.length?resolve():fail();
    media.start();
    const start=context.currentTime;
    node.onended=()=>{
      cancelAnimationFrame(frame);
      draw(1);
      if(media.state==='recording')media.stop();
    };
    node.start();
    function tick(){
      const position=Math.min(1,(context.currentTime-start)/buffer.duration);
      draw(position);progress(Math.floor(100*position));
      frame=requestAnimationFrame(tick);
    }
    tick();
    timer=window.setTimeout(fail,buffer.duration*1000+5000);
  });
  signal.throwIfAborted();
  return new Blob(parts,{type:media.mimeType.split(';')[0]});
 }finally{
   clearTimeout(timer);
   cancelAnimationFrame(frame);
   if(recorder?.state==='recording')recorder.stop();
   stream?.getTracks().forEach(track=>track.stop());
   void context.close();
 }
}
