"""Render two evidence-led edits from the measured voice alignment and the actual viewer."""
import argparse,bisect,functools,json,math,os,re,subprocess
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont
here=Path(__file__).resolve().parent
root=here.parents[2]
arg=argparse.ArgumentParser()
arg.add_argument('cut',choices=['feature','portrait'])
arg.add_argument('--assets',type=Path,default=root/'output/tool-call-film')
arg.add_argument('--media',type=Path,default=root/'public/articles/tool-call-race')
args=arg.parse_args();cut=args.cut; assets=args.assets;media=args.media;media.mkdir(parents=True,exist_ok=True)
p=cut=='portrait';W,H=(720,1280) if p else (1280,720);fps=24
ink='#111722';white='#f5f1e7';orange='#ffac76';cyan='#85d4e7';lime='#d9ff4b';muted='#a9b8c2';line='#34404b';red='#ff947d'
m=58 if p else 76
def read(f):return json.loads(f.read_text())
pilot=read(here.parent/'pilot.json');trials=pilot['trials'];proof=read(assets/'proof.json')
script='\n\n'.join(row[1] for row in read(here/'script.json')[cut])
alignment_path=assets/(cut+'-alignment.json')
audio=assets/(cut+'-narration.mp3')
if audio.is_file() and alignment_path.is_file():
 align=read(alignment_path)
 assert script==''.join(align['characters'])
 starts=align['character_start_times_seconds'];ends=align['character_end_times_seconds']
 words=[(a.group(),starts[a.start()],ends[a.end()-1]) for a in re.finditer(r'\S+',script)]
else:
 timeline=read(here/(cut+'-timeline.json'))
 words=[(w['text'],w['start'],w['end']) for w in timeline['words']]
 assert script.split()==[w[0] for w in words]
 starts=[None]*len(script)
 for word,match in zip(words,re.finditer(r'\S+',script)):starts[match.start()]=word[1]
 audio=assets/(cut+'-published.m4a')
 if not audio.is_file(): raise ValueError('Extract the existing narration as described in the film README.')
duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(audio)]))
fontroot=Path('/System/Library/Fonts');sr=fontroot/'Supplemental'
@functools.lru_cache(None)
def ft(size,kind='bold'):
 file={'bold':sr/'Arial Bold.ttf','regular':sr/'Arial.ttf','mono':fontroot/'Menlo.ttc','heavy':sr/'Arial Black.ttf'}[kind]
 return ImageFont.truetype(str(file),int(size))
def txt(d,xy,s,size,color=white,kind='bold',anchor=None):
 d.text(xy,str(s),font=ft(size,kind),fill=color,anchor=anchor,stroke_width=0)
def timed(t):return f'{t/1000:.3f} s'
def header(d,label,section):
 txt(d,(m,125 if p else 42),label,22 if p else 18,cyan,'mono')
 d.line((m,172 if p else 77,W-m,172 if p else 77),fill=line,width=2)
 txt(d,(m,185 if p else 91),section,44 if p else 42)
def shot(im,name,box):
 src=Image.open(assets/'viewer'/f'{cut}-{name}.png').convert('RGB')
 if name=='console' and not p:src=src.crop((0,0,src.width,325))
 x,y,w,h=box; factor=min(w/src.width,h/src.height);size=(round(src.width*factor),round(src.height*factor))
 src=src.resize(size,Image.Resampling.LANCZOS);im.paste(src,(round(x+(w-size[0])/2),round(y+(h-size[1])/2)))
def field(d,y,left,right,color=white):
 txt(d,(m,y),left,27 if p else 31,color,'mono');txt(d,(W-m,y),right,25 if p else 30,white,'mono','ra')
 d.line((m,y+46,W-m,y+46),fill=line,width=2)
def topy():return 340 if p else 211
def rows(d,rows,start=None):
 y=topy() if start is None else start
 for i,(a,b,c) in enumerate(rows):field(d,y+i*(78 if p else 62),a,b,c)
def hero(d,value,label,color=orange):
 size=106 if p else 152
 txt(d,(m,380 if p else 162),value,size,color,'heavy')
 txt(d,(m,553 if p else 368),label,32 if p else 34,white)
def small(d,xy,s,size=23,c=muted):txt(d,xy,s,size,c,'mono')
def code(d,lines,start=None,size=None):
 y=start or topy();f=size or (22 if p else 29)
 for i,(val,col) in enumerate(lines):
  txt(d,(m,y+i*int(f*1.62)),val,f,col,'mono')
scenes=[]
for phrase,name in read(here/'scenes.json')[cut]:
 idx=script.index(phrase);scenes.append((starts[idx],name))
assert [s[0] for s in scenes]==sorted(s[0] for s in scenes)
scenestarts=[s[0] for s in scenes]
def stamp(s):
 u=round(s*1000);return f'{u//3600000:02}:{u//60000%60:02}:{u//1000%60:02}.{u%1000:03}'
cues=[];group=[]
for word in words:
 current=' '.join(w[0] for w in group+[word])
 if group and (len(current)>(28 if p else 44) or len(group)>=(5 if p else 7) or word[1]-group[-1][2]>.36):
  cues.append(group);group=[]
 group.append(word)
 if re.search(r'[.!?]$',word[0]) or (len(group)>=3 and re.search(r'[,;]$',word[0])):
  cues.append(group);group=[]
if group:cues.append(group)
substart=[g[0][1] for g in cues]
subend=[min(max(g[-1][2]+.085,g[0][1]+.28),substart[i+1] if i+1<len(cues) else duration) for i,g in enumerate(cues)]
(media/(cut+'.vtt')).write_text('WEBVTT\n\n'+'\n\n'.join(f'{stamp(g[0][1])} --> {stamp(subend[i])}\n'+' '.join(w[0] for w in g) for i,g in enumerate(cues))+'\n')
(media/(cut+'-transcript.txt')).write_text(script+'\n')
def bg():
 im=Image.new('RGB',(W,H),ink);d=ImageDraw.Draw(im);d.rectangle((0,0,14,H),fill='#29255b');return im
@functools.lru_cache(maxsize=52)
def framebg(name,key):
 im=bg();d=ImageDraw.Draw(im);b=topy()
 if name=='winner':
  header(d,'DIRECT   /   RUN 04','Fastest measured run')
  if p:
   shot(im,'fastest',(m,290,W-2*m,520))
  else:
   txt(d,(m,214),'20.951',112,orange,'heavy');txt(d,(m,365),'seconds',39,white)
   shot(im,'fastest',(660,163,510,336))
 elif name in ['raw','parse','fences']:
  header(d,'NODE 26.13.1   /   STDOUT','Parsing the raw answer')
  if name=='raw':
   code(d,[('answer line 1',muted),(trials[3]['answer'].splitlines()[0],orange),('[',white),('  {',white),('    "id": "qa",',cyan),('    "first": "Verdict",',cyan)],size=29 if p else 33)
  elif name=='parse':
   code(d,[(proof['log'][3],white),('',white),('SyntaxError:',red),(proof['log'][4].split(': ',1)[1].split(', "')[0],red)][:2 if key==0 else 4],size=29 if p else 39)
  else:
   hero(d,trials[3]['answer'].splitlines()[0],'First line of the saved answer',orange)
 elif name in ['brief','direct','native','recoverui','replay']:
  title={'brief':'The catalogue task','direct':'Direct tools · first run','native':'Code Mode · first run','recoverui':'Code Mode · second run','replay':'Replay the four runs'}[name]
  header(d,'APP COMPOSER   /   VIEWER CAPTURE',title)
  if name=='brief': selected='console'
  elif name=='replay':selected='play-'+str(key).zfill(2)
  elif name=='recoverui':selected='recovery-'+('lane-' if p else 'lanes-')+str(min(5,key))
  elif name=='native':selected='native-first' if p else 'opening-lanes-'+str(min(5,key))
  else:selected='opening-'+('lane-' if p else 'lanes-')+str(min(5,key))
  shot(im,selected,(m,280 if p else 155,W-m*2,610 if p else 355))
 elif name=='manifest':
  header(d,'CATALOGUE   /   manifest.json','Role IDs at version 1.0.0')
  rows(d,[(v,str(len(v))+' characters',lime if i in [0,4] else muted) for i,v in enumerate(proof['ids'])],start=182)
 elif name=='fields':
  header(d,'ROLE PACKS   /   OUTPUT','Two roles, four fields')
  rows(d,[('qa','Verdict',cyan),('','Release blocker',white),('programmer','Reproduction',orange),('','Reviewer',white)],start=210)
 elif name in ['directlist','architect']:
  header(d,'DIRECT   /   MCP TRACE','Pages actually read')
  rows(d,[(r['path'].rsplit('/',1)[-1],timed(r['finishedMs']),orange if i==3 else white) for i,r in enumerate(trials[0]['requests'])][:4 if name=='architect' else min(4,1+key)],start=210)
 elif name=='code':
  header(d,'NATIVE   /   EXECUTE 02','The batched call')
  lines=proof['nativeCode'].splitlines()
  if p:
   show=['const [qa, prog] =','await Promise.all([','  tools.publicsite.read_page({','    url: "/roles/v1/qa.md"','  }),','  tools.publicsite.read_page({','    url: "/roles/v1/programmer.md"','  })',']);']
  else:show=lines
  code(d,[(v,cyan if ('qa.md' in v or 'programmer.md' in v) else white) for v in show],start=338 if p else 217,size=27 if p else 28)
 elif name=='branch':
  header(d,'NATIVE   /   READ DEPENDENCIES','One manifest, two documents')
  nodes=[('1','manifest.json',orange),('2','qa.md',cyan),('2','programmer.md',cyan)]
  yy=370 if p else 210
  for i,(n,s,c) in enumerate(nodes[:min(3,1+key)]):
   yy2=yy+i*(106 if p else 82);x=m+(55 if i else 0)
   if i:d.line((m+15,yy+40,m+15,yy2+16,x-8,yy2+16),fill=cyan,width=3)
   d.ellipse((x,yy2+7,x+19,yy2+26),fill=c)
   txt(d,(x+35,yy2-1),s,38 if p else 46,c,'mono')
 elif name=='counts':
  header(d,'CODE MODE   /   RUN 02','Inside the batch')
  rows(d,[('Outer calls','2',cyan),('Page reads','3',white),('Model steps','3',white)])
 elif name=='times':
  header(d,'MCP TRACE   /   RUN 02','The server read them in order')
  rows(d,[(r['path'].split('/')[-1],f"{r['startedMs']:,} → {r['finishedMs']:,} ms",cyan) for r in trials[1]['requests'][1:]],start=252)
 elif name in ['wrong','recover','steps']:
  header(d,'CODE MODE   /   RUN 03',{'wrong':'Wrong tool name','recover':'Recovery through execute','steps':'The extra model step'}[name])
  if name=='wrong':
   code(d,[('publicsite',white),('status: error',red),('MCP reads: 0',muted)],start=380 if p else 229,size=38 if p else 53)
  elif name=='recover':
   rows(d,[(t['name'],t['status'],red if t['status']=='error' else cyan) for t in trials[2]['tools']])
  else:
   rows(d,[(str(i+1).zfill(2),s['reason'],cyan if i==3 else white) for i,s in enumerate(trials[2]['steps'])])
 elif name in ['fieldscheck','score']:
  header(d,'FOUR RECEIPTS   /   ABBA','Could software use the answer?' if not p else 'Could software use it?')
  if p:
   rows(d,[('Correct fields','4 / 4',cyan),('Bare JSON','3 / 4',orange)])
  else:
   rows(d,[(f"{i+1:02}  {t['mode']}",'bare JSON' if t['checks']['bareJson'] else 'Markdown fences',cyan if t['checks']['bareJson'] else orange) for i,t in enumerate(trials)],start=198)
 elif name=='medians':
  header(d,'TWO TRIALS PER MODE','Median elapsed time')
  yy=370 if p else 220
  for i,(label,v,c) in enumerate([('Direct',35.3215,orange),('Code Mode',27.5525,cyan)]):
   y=yy+i*(132 if p else 92);txt(d,(m,y),label,32,c);txt(d,(W-m,y),f'{v:.2f} s',34,white,'mono','ra');d.rectangle((m,y+54,m+(W-2*m)*(v/40),y+67),fill=c)
  small(d,(m,yy+2*(132 if p else 92)+12),'Uncached input: +6.6% in Code Mode',22 if p else 25)
 elif name=='cta':
  d.rectangle((0,0,W,H),fill='#292297')
  txt(d,(m,282 if p else 118),'Tool Call',75 if p else 92,white,'heavy')
  txt(d,(m,380 if p else 225),'Race',75 if p else 92,lime,'heavy')
  y=616 if p else 405
  txt(d,(m,y),'composer.loftwah.com',36 if p else 46,white,'mono')
  txt(d,(m,y+55),'/benchmarks/tool-call-race',29 if p else 38,white,'mono')
 return im
def subtitle(im,idx,highlight):
 if idx<0:return
 g=cues[idx];d=ImageDraw.Draw(im);size=42 if p else 37
 # Single- or double-line caption slab; keep each highlighted word in its exact position.
 capfont=ft(size);linewords=[[]];maxwidth=W-2*m-34
 for i,(token,*unused) in enumerate(g):
  row=linewords[-1];pending=' '.join(g[j][0] for j in row+[i])
  if row and d.textlength(pending,font=capfont)>maxwidth:linewords.append([])
  linewords[-1].append(i)
 heights=54 if p else 46;yy=(1012 if p else 611)-(len(linewords)-1)*heights/2
 for li,row in enumerate(linewords):
  text=' '.join(g[j][0] for j in row);width=d.textlength(text,font=capfont);x=(W-width)/2;y=yy+li*heights
  d.rounded_rectangle((x-13,y-7,x+width+13,y+size+10),radius=7,fill='#080b11')
  for j in row:
   val=g[j][0];txt(d,(x,y),val,size,lime if j==highlight else white)
   x+=d.textlength(val+' ',font=capfont)
n=math.ceil(duration*fps)
video=media/(cut+'.mp4')
cmd=['ffmpeg','-nostdin','-v','error','-y','-f','rawvideo','-pixel_format','rgb24','-video_size',f'{W}x{H}','-framerate',str(fps),'-i','pipe:0','-i',str(audio),'-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','128k','-af','loudnorm=I=-16:TP=-1.5:LRA=7','-ar','48000','-movflags','+faststart',str(video)]
proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
laststate=None;frame=None
for i in range(n):
 t=i/fps;si=max(0,bisect.bisect_right(scenestarts,t)-1);offset=t-scenestarts[si];name=scenes[si][1]
 key=min(23,int(offset*6.25)) if name=='replay' else min(5,int(offset*1.45)) if name in ['direct','native','recoverui','directlist','branch','parse'] else 0
 ci=bisect.bisect_right(substart,t)-1
 if ci>=0 and t>=subend[ci]:ci=-1
 highlight=next((j for j,(_,s,e) in enumerate(cues[ci]) if s<=t<e),-1) if ci>=0 else -1
 state=(name,key,ci,highlight)
 if state!=laststate:
  im=framebg(name,key).copy();subtitle(im,ci,highlight);frame=im.tobytes();laststate=state
 proc.stdin.write(frame)
proc.stdin.close()
if proc.wait()!=0:raise RuntimeError('ffmpeg failed')
timeline={'coordinates':f'{W}x{H}','fps':fps,'sourceVoiceSeconds':duration,'scenes':[{'start':round(s,3),'name':name} for s,name in scenes],'words':[{'text':text,'start':s,'end':e} for text,s,e in words]}
if alignment_path.is_file() and audio.suffix=='.mp3':
 (here/(cut+'-timeline.json')).write_text(json.dumps(timeline,separators=(',',':'),ensure_ascii=False)+'\n')
print(cut, duration, n, video.stat().st_size, 'bytes')
