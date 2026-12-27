// App Composer · original 15-second animated field note.
// Frozen public captures and score are identical in both visual treatments.
const canvas = document.querySelector('#c');
const context = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const portrait = params.get('format') === '9:16';
const ticket = params.get('treatment') === 'ticket' || params.get('format') === 'ticket';
const titleRevision = params.get('title') === 'use';
const compact = !ticket && ['1:1','4:5'].includes(params.get('format'));
const W = portrait || compact ? 1080 : 1920;
const H = compact && params.get('format') === '4:5' ? 1350 : portrait ? 1920 : 1080;
canvas.width = W;
canvas.height = H;
const orange = '#fc5b05';
// Frozen comparison. GitHub and HTTPS were read independently.
const released = 'b09cb883b15b';
const served = 'b09cb883b15b';
const scenes = [
  { from: 0, title: [titleRevision ? 'Use your' : 'Bring your', 'coding agent.'], label: 'APP COMPOSER / GET READY',
    detail: 'Open a folder. Copy the setup request.', source: 'ready' },
  { from: 5, title: ['Ship a tiny', 'Hello app.'], label: 'CLOUDFLARE WORKERS / HTTPS',
    detail: 'A real page your agent can verify.', source: 'hello' },
  { from: 10, title: ['Check the', 'served source.'], label: 'HELLO REFERENCE / BUILD RECEIPT',
    detail: 'The live build should match your source.', source: 'receipt' },
];
const palette = ticket
  ? { background: '#f6f3e9', text: '#211917', muted: '#5f4637', rule: '#9b7c6a', panel: '#eee6d6' }
  : { background: '#15161a', text: '#ffffff', muted: '#c2bdb6', rule: '#5f4c41', panel: '#252227' };

async function loadImage(file) {
  const item = new Image();
  item.src = mediaAssets[file];
  await item.decode();
  return item;
}
const clamp = value => Math.max(0, Math.min(1, value));
const ease = value => 1 - (1 - clamp(value)) ** 3;

function box(x, y, w, h, fill, radius = 0) {
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
  context.fillStyle = fill;
  context.fill();
}
function text(wording, x, y, size, color, weight = 600) {
  context.font = `${weight} ${size}px Studio`;
  context.fillStyle = color;
  context.fillText(wording, x, y);
}
function border(x, y, w, h, color, radius = 28) {
  context.beginPath();
  context.roundRect(x, y, w, h, radius);
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.stroke();
}
function imageAt(image, clip, x, y, w, h) {
  const [sx, sy, sw, sh] = clip;
  const ratio = Math.min(w / sw, h / sh);
  context.save();
  context.beginPath();
  context.roundRect(x, y, w, h, 24);
  context.clip();
  box(x, y, w, h, '#17181b');
  const drawnW = sw * ratio, drawnH = sh * ratio;
  context.drawImage(image, sx, sy, sw, sh, x + (w - drawnW) / 2, y + (h - drawnH) / 2, drawnW, drawnH);
  context.restore();
}
// Signal, composed for feed embeds. The picture stays still while the proof arrives.
function feed(scene, index, time, enter, ready, hello) {
  const tall = H > W;
  const x = 80, w = W - 2*x, y = tall ? 425 : 262, h = tall ? 555 : 485;
  const elapsed = time - scene.from;
  box(0,0,W,H,palette.background);
  text(['GET READY','HELLO APP','BUILD RECEIPT'][index]+' · 1 DEC 2026',x,111,36,'#ff863f',700);
  text('0'+(index+1)+'/03',850,111,36,palette.muted,600);
  const left = x + 18*(1-enter);
  if (tall) {
    scene.title.forEach((line,n) => text(line,left,248+n*103,107,palette.text,700));
  } else {
    text(scene.title.join(' '),left,211,65,palette.text,700);
  }
  if (scene.source === 'ready') imageAt(ready,[0,384,530,220],x,y,w,h);
  else if (scene.source === 'hello') imageAt(hello,[15,55,1038,505],x,y,w,h);
  else if (params.get('receipt') === 'original') receipt(x,y,w,h,elapsed);
  else {
    box(x,y,w,h,palette.panel,24);
    text('ready.loftwah.com',x+42,y+h*.19,60,palette.text,700);
    for (const [n,label,revision] of [[0,'Git release',released],[1,'Live build',served]]) {
      if (n && elapsed < .62) continue;
      const baseline = y+h*(.42+n*.19);
      text(label,x+42,baseline,43,palette.muted,500);
      text(revision,x+336,baseline,58,palette.text,700);
    }
    if (elapsed >= 1.2 && released === served) {
      text('Both revisions match.',x+42,y+h*.86,57,'#ff8a53',700);
    }
  }
  border(x,y,w,h,palette.rule,24);
  text(scene.detail,x,y+h+91,43,palette.muted,500);
  for (let n=0;n<3;n++) {
    const start = x+n*312;
    box(start,H-148,296,9,palette.rule,4);
    box(start,H-148,296*clamp(time/5-n),9,orange,4);
    text(['Agent','Live page','Build check'][n],start,H-80,40,n===index?palette.text:palette.muted);
  }
}

function dispatch(scene, index, enter, ready, hello, elapsed) {
  box(0,0,W,H,'#f6f3e9');
  box(89,80,1742,915,'#fffdf5',30);
  border(89,80,1742,915,'#bfa896',30);
  context.strokeStyle = '#bfa896';
  context.lineWidth = 3;
  context.setLineDash([9,14]);
  context.beginPath();
  context.moveTo(1210,111);
  context.lineTo(1210,962);
  context.stroke();
  context.setLineDash([]);

  const left = 153;
  text(scene.label,left,151,30,'#972b00',700);
  text(scene.title.join(' '),left,265,77,palette.text,700);
  if (scene.source === 'ready') {
    // This closer crop gives precedence to the named agent and Copy action.
    imageAt(ready,[0,384,530,220],left,322,1005,467);
  } else if (scene.source === 'hello') {
    imageAt(hello,[15,55,1038,505],left,322,1005,467);
  } else {
    receipt(left,322,1005,467,elapsed);
  }
  text(scene.detail,left,905,42,palette.text,500);

  const rail = 1274;
  const stages = ['Your agent', 'Live reference', 'Build receipt'];
  text('APP COMPOSER',rail,155,27,'#972b00',700);
  for (let n=0;n<stages.length;n++) {
    const y=258+n*156;
    box(rail,y,485,123,n===index?'#fdcbb4':'#f4ece1',12);
    text(stages[n],rail+27,y+74,44,palette.text,700);
    if (n < index) {
      text('✓',rail+403,y+76,48,'#375639',700);
    } else if (n === index) {
      box(rail+410-14*enter,y+58-14*enter,28*enter,28*enter,orange,14*enter);
    }
  }
  if (index === 2) text('TRY IT IN GET READY',rail,905,31,'#972b00',700);
}

function progress(time) {
  const left = portrait ? 90 : 110;
  const right = W - left;
  const y = portrait ? 1690 : 949;
  const dot = ticket ? 10 : 16;
  context.strokeStyle = palette.rule;
  context.lineWidth = ticket ? 3 : 4;
  context.beginPath();
  context.moveTo(left,y);
  context.lineTo(right,y);
  context.stroke();
  const remaining = clamp(time / 15);
  context.strokeStyle = orange;
  context.lineWidth = ticket ? 3 : 7;
  context.beginPath();
  context.moveTo(left,y);
  context.lineTo(left + (right - left) * remaining,y);
  context.stroke();
  for (const [index, scene] of scenes.entries()) {
    const position = left + (right - left) * index / 3;
    const names = ['YOUR AGENT', 'LIVE REFERENCE', 'BUILD RECEIPT'];
    box(position-dot/2,y-dot/2,dot,dot,time >= scene.from ? orange : palette.rule, dot/2);
    text(names[index],position,y+(portrait?53:42),portrait?23:24,palette.muted,700);
  }
}
function receipt(x, y, w, h, elapsed) {
  box(x,y,w,h,palette.panel,24);
  border(x,y,w,h,palette.rule,24);
  const m = portrait ? 49 : 44;
  text('https://ready.loftwah.com',x+m,y+h*.18,portrait?47:44,palette.text,700);
  text('GIT RELEASE SOURCE',x+m,y+h*.33,26,palette.muted,700);
  text(released,x+m,y+h*.46,portrait?63:57,palette.text,700);
  if (elapsed >= .62) {
    text('SERVED BUILD.JSON',x+m,y+h*.61,26,palette.muted,700);
    text(served,x+m,y+h*.74,portrait?63:57,palette.text,700);
  }
  if (elapsed >= 1.2 && released === served) {
    const badgeColor = ticket ? '#952f00' : '#ff8a53';
    text('MATCH · PUBLISHED HELLO REFERENCE',x+m,y+h*.91,portrait?28:27,badgeColor,700);
  }
}

Promise.all([loadImage('ready.png'), loadImage('hello.png'), new FontFace('Studio', `url(${mediaAssets['SpaceGrotesk.ttf']})`, {weight:'300 700'}).load()])
  .then(([ready, hello, font]) => {
    document.fonts.add(font);
    window.TIMELINE = { width: W, height: H, fps: 30, frames:450 };
    window.renderFrame = time => {
      const index = Math.min(2,Math.floor(time/5));
      const scene = scenes[index];
      const enter = ease((time - scene.from) / .63);
      if (compact && !ticket) return feed(scene,index,time,enter,ready,hello);
      if (ticket) { dispatch(scene, index, enter, ready, hello, time - scene.from); return; }
      box(0,0,W,H,palette.background);
      const x = portrait ? 90 : 110;
      // The orange path borrows the reference artwork’s signal beam.
      const center = portrait ? 770 : 1440;
      context.strokeStyle = '#393133';
      context.lineWidth = 2;
      for (const radius of [165, 245, 320, 400]) {
        context.beginPath();
        context.arc(center,portrait?1130:465,radius,0,Math.PI*2);
        context.stroke();
      }
      const titleY = portrait ? 344 : 409;
      const titleSize = portrait ? 126 : 111;
      const titleOffset = (1-enter)*22;
      context.globalAlpha = Math.max(.45,enter);
      text(scene.label,x,portrait?180:210,portrait?31:29,ticket?'#972b00':'#ff863f',700);
      scene.title.forEach((line,lineIndex) =>
        text(line,x + titleOffset,titleY + titleSize*.97*lineIndex,titleSize,palette.text,700)
      );
      text(scene.detail,x,titleY + (portrait?218:223),portrait?42:40,palette.muted,500);
      context.globalAlpha = 1;

      const artX = portrait ? 90 : 958 + (1-enter)*25;
      const artY = portrait ? 735 + (1-enter)*24 : 211;
      const artW = portrait ? 900 : 840;
      const artH = portrait ? 730 : 583;
      if (scene.source === 'ready') {
        imageAt(ready,[0,225,552,394],artX,artY,artW,artH);
      } else if (scene.source === 'hello') {
        imageAt(hello,portrait?[18,54,1040,530]:[13,51,1039,525],artX,artY,artW,artH);
      } else {
        receipt(artX,artY+54,artW,artH-108,time - scene.from);
      }
      if (scene.source !== 'receipt') border(artX,artY,artW,artH,palette.rule,24);
      progress(time);
    };
    window.renderFrame(0);
  });
