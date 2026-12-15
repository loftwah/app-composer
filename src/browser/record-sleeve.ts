export const demos = [
 ['Ghosts in the Dependency Tree','Build After Midnight','Industrial'],
 ['Last Tram Underwater','Motel Aquarium','Dub'],
 ['Piano in the Freight Lift','Felt Teeth','Modern classical'],
 ['Please Hold the Moon','Switchboard Choir','Ambient'],
 ['Out of Order Again','Loose Bearings','Garage'],
 ['Borrowed Static','The Lost Frequencies Dept.','Tape loops'],
 ['Do Not Fold the Ocean','Paper Harbour','Surf'],
 ['Fifteen Minutes of Rain','Borrowed Roof','Field recording'],
 ['Freight Train Lullabies','Sleeper Service','Country'],
 ['Where the Wires Sleep','Low Voltage Club','Downtempo'],
] as const;
export const inks = [
 ['#140d29','#ff8252','#ffc8ed','#a684ff'],
 ['#071925','#cffb7a','#dcfcff','#4ce4de'],
 ['#231111','#ffcb61','#fff4e0','#ff5242'],
] as const;
export type Sleeve = {title:string;artist:string;genre:string;palette:number;seed:number;peaks?:number[]};

function block(c:CanvasRenderingContext2D,value:string,y:number,max:number,limit:number){
 const words=value.split(/\s+/);
 for(let size=max;size>=16;size-=2){
  c.font='bold '+size+'px Space, sans-serif';
  const rows:string[]=[];
  let row='';
  for(const word of words){
   const next=row?row+' '+word:word;
   if(row&&c.measureText(next).width>941){rows.push(row);row=word}else row=next;
  }
  rows.push(row);
  if(size>16&&(rows.some(r=>c.measureText(r).width>941)||rows.length*size>limit))continue;
  rows.forEach((line,i)=>c.fillText(line,65,y+(i+.8)*size,941));
  break;
 }
}
export function sleeve(canvas:HTMLCanvasElement,entry:Sleeve,vertical=false){
 const c=canvas.getContext('2d')!;
 const [ground,sun,ink,ridge]=inks[entry.palette];
 const h=vertical?1920:1080;
 canvas.width=1080;canvas.height=h;
 c.fillStyle=ground;c.fillRect(0,0,1080,h);
 const offset=vertical?225:0;
 c.translate(0,offset);
 c.fillStyle=ink;
 block(c,entry.artist.toUpperCase(),57,41,48);
 c.fillStyle=sun;
 block(c,entry.title,130,114,223);
 const bottom=vertical?1220:944;
 const phase=entry.seed*.73;
 const x=540+215*Math.sin(phase),y=vertical?697:590;
 const radius=vertical?294:202;
 c.save();
 c.beginPath();c.rect(65,366,950,bottom-366);c.clip();
 for(let i=1;i<=99;i++){
   c.fillStyle=ink;
   c.fillRect(65+Math.abs(950*Math.sin(51*i+phase)),370+Math.abs((bottom-372)*Math.cos(i*19)),3,3);
 }
 c.save();
 c.beginPath();c.arc(x,y,radius,0,2*Math.PI);c.clip();
 const sky=c.createLinearGradient(0,y-radius,0,y+radius);
 sky.addColorStop(0,sun);sky.addColorStop(1,ridge);
 c.fillStyle=sky;c.fillRect(0,350,1080,bottom);
 c.fillStyle=ground;
 for(let i=0;i<21;i++)c.fillRect(0,y-31+i*14,1080,1+i*.36);
 c.restore();
 const rows=vertical?39:29;
 const depth=vertical?360:240;
 const amplitude=vertical?250:167;
 c.lineJoin='round';
 for(let i=0;i<rows;i++){
   const t=i/(rows-1);
   c.beginPath();
   for(let j=0;j<240;j++){
     const f=j/239;
     const a=entry.peaks?.[j]??(.55+.24*Math.sin(j*.13+phase)+.18*Math.cos(j*.071-phase));
     const shape=Math.pow(Math.sin(Math.PI*f),1.4);
     const wobble=Math.sin(f*14+phase+t*4)*.32+Math.cos(f*7-t*8)*.28;
     const py=bottom+4-(1-t)*depth-amplitude*shape*(.52+wobble+.66*a)*(1-.54*t);
     c.lineTo(64+952*f,py);
   }
   c.lineTo(1016,bottom+10);c.lineTo(64,bottom+10);c.closePath();
   c.fillStyle=ground;c.fill();
   c.lineWidth=2.7;
   c.strokeStyle=i%6===0?ink:ridge;c.stroke();
 }
 c.restore();
 c.fillStyle=ink;
 c.fillRect(65,bottom,950,4);
 c.font='bold 28px monospace';
 c.fillText(entry.genre.toUpperCase(),65,bottom+64,500);
 c.textAlign='right';
 c.fillStyle=sun;
 c.fillText('FICTIONAL ALBUM  /  '+String(entry.seed+1).padStart(2,'0'),1015,bottom+64);
 c.textAlign='left';
 canvas.setAttribute('aria-label',entry.title+' by '+entry.artist+' · '+entry.genre+' · fictional album');
}
