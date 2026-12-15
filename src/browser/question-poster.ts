import { questions } from '../lib/workshop-questions.ts';

const palettes=[
 ['#251532','#fff6dd','#ff6950','#e7baee'],
 ['#c2f4ed','#102247','#2258b8','#ffdb81'],
 ['#ff5528','#190b12','#fff5d6','#f9cf3c'],
 ['#301365','#ffe9c5','#ff89be','#73f1e7'],
 ['#bedc40','#182620','#17695b','#fffdec'],
 ['#ffd9ea','#381137','#d73830','#fffac3'],
 ['#1843bb','#fff9e9','#ffd54e','#ed673a'],
];

export function paintPoster(canvas:HTMLCanvasElement,index:number,text:string,tall=false,small=false){
 const {category,style,variation:v}=questions[index];
 const [paper,ink,accent,light]=palettes[style];
 const height=tall?1920:1350;
 const scale=small?1/3:1;
 canvas.width=1080*scale;
 canvas.height=height*scale;
 const c=canvas.getContext('2d')!;
 c.scale(scale,scale);
 const box=(x:number,y:number,w:number,h:number,color:string,r=0)=>{
   c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
 };
 const dot=(x:number,y:number,r:number,color:string)=>{
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();
 };
 const line=(x:number,y:number,X:number,Y:number,color:string,w=10)=>{
   c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
 };
 const type=(s:string,x:number,y:number,size:number,color:string,family='Space')=>{
   c.font='bold '+size+'px '+family+',sans-serif';c.fillStyle=color;c.fillText(s,x,y);
 };
 box(0,0,1080,height,paper);
 c.translate(0,tall?190:0);
 const mono='monospace';
 // Each set has its own drawing, lettering and grid.
 c.save();
 c.translate(0,tall?170:0);
 if(style===0){
   // Evidence board with three pinned fragments and thread.
   for(let y=765;y<1350;y+=32)for(let x=0;x<1080;x+=32)dot(x,y,2,'#51365f');
   const pins=[[214,950+54*v],[530,838],[842,1010-50*v]];
   pins.forEach(([x,y],i)=>{
     c.save();c.translate(x,y);c.rotate([-.13,.09,-.21][(i+v)%3]);
     box(-130,-40,260,294,ink);box(-108,0,216,182,light);
     type(['{ }','?','...'][(i+v)%3],-70,128,108,paper,mono);
     line(-102,217,53,217,paper,7);c.restore();
   });
   pins.forEach(([x,y],i)=>{const [X,Y]=pins[(i+1)%3];line(x,y,X,Y,accent,7);dot(x,y,19,accent);dot(x-4,y-6,6,ink)});
 }else if(style===1){
   // Early browser chrome and pixel cursor.
   box(94,806,886,419,ink);box(80,792,886,419,ink);box(93,805,860,393,light);
   box(106,818,834,66,accent);type(['index.html','reply.txt','404.html'][v],132,867,40,'white',mono);
   box(868,828,55,45,light);type('×',882,865,42,ink);
   for(let i=0;i<5;i++)box(140,927+i*48,[455,668,484,329,501][(i+v)%5],17,i===v?accent:ink);
   c.translate(551+v*60,976);c.rotate(-.26);
   for(const [y,row] of ['x','xx','xox','xoox','xooox','xoooox','xoooxxx','xxox','x xox','  xox','   x'].entries())
     [...row].forEach((t,x)=>{if(t!==' ')box(x*23,y*23,24,24,t==='x'?ink:'white')});
 }else if(style===2){
   // A torn incident ticket.
   box(66,805,948,410,accent);
   for(let x=66;x<=1014;x+=38){dot(x,805,10,paper);dot(x,1215,10,paper)}
   type(['TEMP','AWAY','SPACE'][v],96,1006,166,ink,mono);
   line(106,1040,974,1040,ink,6);
   for(let i=0,x=114;x<968;i++){const w=[6,20,3,9,14][(i+v)%5];box(x,1070,w,90,ink);x+=w+11}
 }else if(style===3){
   // Cassette, disc and diskette.
   for(let i=0;i<7;i++)line(0,920+i*42,1080,820+i*42,i%2?accent:light,22);
   c.translate(540,1010);c.rotate(-.1);
   if(v===0){
     box(-374,-214,748,428,ink,38);box(-345,-180,690,283,accent,23);box(-286,-88,572,164,paper,82);
     for(const x of [-190,190]){dot(x,0,62,ink);dot(x,0,34,paper)}
     box(-240,138,480,44,paper,12);
   }else if(v===1){
     dot(0,0,251,ink);dot(0,0,240,light);
     for(let i=0;i<28;i++){c.rotate(.012);line(-235,0,235,0,accent,5)}
     dot(0,0,88,ink);dot(0,0,53,paper);
   }else{
     box(-230,-226,460,452,ink,24);box(-141,-226,286,153,accent);box(36,-204,52,105,paper);
     box(-169,-32,338,252,light,16);
     for(let i=0;i<4;i++)line(-126,20+i*46,126,20+i*46,paper,6);
   }
 }else if(style===4){
   // A robot with a different expression on each card.
   line(533,951,533,791,ink,24);dot(533,793,47,accent);
   box(130,950,820,147,accent,45);box(193,862,694,351,ink,93);
   for(const x of [385,695]){
     dot(x,995,82,light);dot(x+(v-1)*39,994,34,ink);
   }
   for(let i=0;i<8;i++)box(433+i*29,1120-(i+v)%3*7,16,33,paper,5);
 }else if(style===5){
   // Film strip with hand-cut frames.
   c.translate(540,1004);c.rotate([-.08,.08,-.04][v]);box(-660,-201,1320,402,ink);
   for(let i=-10;i<11;i++)for(const y of [-179,151])box(i*59,y,31,25,paper,5);
   for(let i=-1;i<=1;i++){
     const x=362*i;box(x-161,-124,322,248,i===v-1?accent:light,12);
     dot(x,-8,93,ink);c.beginPath();c.moveTo(x-28,-61);c.lineTo(x+58,-8);c.lineTo(x-28,45);c.fillStyle=paper;c.fill();
   }
 }else{
   // Two overlapping speech balloons.
   for(let y=793;y<1246;y+=24)for(let x=72;x<1016;x+=24)dot(x,y,5,'#416bd5');
   for(const [i,x] of [84,540].entries()){
     const y=792+i*110,color=i?accent:ink;
     box(x,y,457,270,color,94);
     c.beginPath();c.moveTo(x+150,y+220);c.lineTo(x+(i?386:60),y+362);c.lineTo(x+295,y+220);c.fillStyle=color;c.fill();
     type([['YES','LESS'],['TAP','!'],['I WAS','WRONG']][v][i],x+45,y+176,v===2?91:116,paper);
   }
 }
 c.restore();
 const stamp=String(index+1).padStart(2,'0');
 type(category.toUpperCase(),74,103,35,ink,mono);
 type(stamp+' / 21',851,103,34,ink,mono);
 line(74,142,1006,142,ink,5);
 const family=['Georgia',mono,'Space','Georgia','Space','Georgia','Space'][style];
 const available=tall?704:535;
 let lines:string[]=[];
 let size=116;
 for(;size>=38;size-=2){
   c.font='bold '+size+'px '+family+',sans-serif';
   lines=[];
   let row='';
   for(const word of text.trim().split(/\s+/)){
     const joined=row?row+' '+word:word;
     if(c.measureText(joined).width>914&&row){lines.push(row);row=word}else row=joined;
   }
   lines.push(row);
   if(lines.every(s=>c.measureText(s).width<=914)&&lines.length*size*1.08<=available)break;
 }
 if(size<38)return false;
 const top=174+(available-lines.length*size*1.08)/2;
 lines.forEach((s,i)=>type(s,74,top+size*(.86+i*1.08),size,ink,family));
 return true;
}
