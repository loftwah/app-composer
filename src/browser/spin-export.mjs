import { skin } from './spin-skins.mjs';
import { paintSlots } from './spin-slots.mjs';
import { reelStops } from '../lib/spin-display.mjs';
import { spinModeLabel } from '../lib/spin-protocol.mjs';
import { spinBrandFiles, spinImageFormats } from '../lib/spin-site.mjs';
import { qrMatrix } from '../lib/qr-code.ts';
import { loadSpinChoiceIcons } from './spin-art.mjs';
import { spinClick, spinChime, reelStop } from './spin-audio.mjs';
import { paintSpinWheel, spinAngleAt, spinDetent, spinDistance, spinDuration, winnerAngle } from './spin-wheel.mjs';

const palette = { ink: '#1d1c25' };
const sizes = Object.fromEntries(spinImageFormats.map(({ id, width, height }) => [id, [width, height]]));
const layouts = {
  landscape: { x: 42, top: 76, textWidth: 482, art: [559, 0, 641, 630], footer: 475, title: 94 },
  square: { x: 54, top: 100, textWidth: 972, art: [54, 345, 972, 505], footer: 904, title: 122 },
  portrait: { x: 54, top: 116, textWidth: 972, art: [54, 394, 972, 703], footer: 1157, title: 137 },
  story: { x: 64, top: 270, textWidth: 952, art: [64, 571, 952, 806], footer: 1468, title: 137 },
};
const types = ['video/mp4;codecs=avc1.420034', 'video/mp4;codecs=avc1', 'video/webm;codecs=vp8', 'video/webm'];
const soundTypes = ['video/mp4;codecs=avc1.420034,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus'];

export function replayVideoType(withSound = false) {
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function' || typeof MediaRecorder === 'undefined') return '';
  return (withSound ? soundTypes : types).find(type => MediaRecorder.isTypeSupported(type)) || '';
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image export is unavailable.');
  return context;
}

function line(context, value, x, y, width, size, weight, colour, outline = false) {
  context.font = `${weight} ${size}px Space, sans-serif`;
  context.fillStyle = colour;
  if (outline) context.strokeText(value, x, y, width);
  context.fillText(value, x, y, width);
}

function wrapLines(context, value, width) {
  const lines = [];
  let part = '';
  for (const glyph of value) {
    if (part && context.measureText(part + glyph).width > width) {
      const space = part.lastIndexOf(' ');
      if (space > 0) {
        lines.push(part.slice(0, space));
        part = part.slice(space + 1);
      } else {
        lines.push(part);
        part = '';
      }
    }
    if (part || glyph !== ' ') part += glyph;
  }
  if (part) lines.push(part.trimEnd());
  return lines;
}

function fitBlock(target, value, x, y, width, height, maxSize, weight, colour, outline = false) {
  let size = maxSize;
  let lines;
  let leading;
  do {
    target.font = `${weight} ${size}px Space, sans-serif`;
    leading = Math.round(size * 1.04);
    lines = wrapLines(target, value, width);
    if (lines.length * leading <= height || size <= 16) break;
    size -= 2;
  } while (true);
  target.textBaseline = 'top';
  const offset = Math.max(0, Math.floor((height - lines.length * leading) / 2));
  lines.forEach((text, index) => line(target, text, x, y + offset + index * leading, width, size, weight, colour, outline));
  target.textBaseline = 'alphabetic';
}

function replayQr(url) {
  const targetUrl = new URL(url);
  if (targetUrl.href.length > 213) targetUrl.searchParams.delete('board');
  return spinQr(targetUrl.href, 4);
}

// The room code must carry the exact shared URL, including draft fragments.
export function spinQr(link, scale = 12) {
  const qr = qrMatrix(link);
  const quiet = 4;
  const size = (qr.size + quiet * 2) * scale;
  const target = makeCanvas(size, size);
  target.fillStyle = '#fff';
  target.fillRect(0, 0, size, size);
  target.fillStyle = palette.ink;
  qr.modules.forEach((row, rowIndex) => row.forEach((dark, colIndex) => {
    if (dark) target.fillRect((colIndex + quiet) * scale, (rowIndex + quiet) * scale, scale, scale);
  }));
  return target.canvas;
}

// Stable decoration keeps each frame of a replay and its still in sync.
function burst(ctx, x, y, slots, winner = 0) {
  const {width, height} = ctx.canvas;
  const glow = ctx.createRadialGradient(x,y,0,x,y,Math.max(width,height)*.72);
  const colours = skin.burst ?? (slots ? ['#ff527b','#980545'] : [
    ['#bd47ff','#5a12b8'], ['#36eae5','#005798'], ['#ff872b','#b51666'], ['#8c7bff','#3221a7']
  ][Math.abs(winner)%4]);
  glow.addColorStop(0,colours[0]);
  glow.addColorStop(.53,colours[1]);
  glow.addColorStop(1,'#1c073e');
  ctx.fillStyle=glow;
  ctx.fillRect(0,0,width,height);
  ctx.save();
  ctx.translate(x,y);
  for(let i=0;i<36;i++){
    ctx.rotate(Math.PI/18);
    ctx.fillStyle=i%2 ? '#ff74ef24' : '#27104e30';
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(2300,-140);
    ctx.lineTo(2300,60);
    ctx.fill();
  }
  ctx.restore();
  for(let i=1;i<=84;i++){
    ctx.save();
    ctx.translate((i*383)%width,(i*577)%height);
    ctx.rotate(i*1.7);
    ctx.fillStyle=['#ffdc28','#54ffec','#ff85cc','#fff'][i%4];
    if(i%4===3){
      ctx.beginPath();
      for(let n=0;n<8;n++){
        ctx.rotate(Math.PI/4);
        ctx.lineTo(n%2?19:5,0);
      }
      ctx.fill();
    }else ctx.fillRect(-4,-11,8,22);
    ctx.restore();
  }
}

function composition(target, wheel, session, qr, style, frame, mark) {
  const { width } = target.canvas;
  const { x, top, textWidth, art, footer, title } = layouts[style];
  const [artX, artY, artWidth, artHeight] = art;
  const wide = style === 'landscape';
  const winner = session.config.entries[session.winner];
  const wins = session.totals[session.winner];
  const spins = session.rounds.length;
  const summary = session.config.bestOf === 1 ? 'One spin' :
    `${spinModeLabel(session.config.bestOf)} · ${spins} ${spins === 1 ? 'spin' : 'spins'}` + (winner ? ` · ${wins} ${wins === 1 ? 'win' : 'wins'}` : '');
  const centerX=artX+artWidth/2;
  const centerY=artY+artHeight/2;
  const dial=Math.min(artWidth,artHeight)*.99;
  target.save();
  burst(target,centerX,centerY,frame.slots,session.winner);
  target.shadowColor='#180539';
  target.shadowBlur=20;
  target.shadowOffsetY=12;
  target.drawImage(wheel,centerX-dial/2,centerY-dial/2,dial,dial);
  target.shadowBlur=0;
  target.shadowOffsetY=0;
  target.fillStyle='#1b053ed9';
  target.beginPath();
  target.roundRect(x-16,top-54,298,72,24);
  target.fill();
  if(mark)target.drawImage(mark,x,top-40,46,46);
  line(target,'Spin.',x+54,top,138,48,750,'white');
  line(target,'by Maestro',x+177,top-3,102,20,650,'#68fff1');
  const note=frame.note??summary;
  const noteWidth=wide ? textWidth : textWidth-341;
  const noteX=wide ? x : width-x-noteWidth;
  target.fillStyle='#1b053e';
  const noteY=wide?401:top-19;
  target.beginPath();
  target.roundRect(noteX-10,noteY-28,noteWidth+20,56,24);
  target.fill();
  target.textAlign='center';
  line(target,note,noteX+noteWidth/2,noteY+10,noteWidth-15,wide?24:31,700,'#68fff1');
  const cx=x+textWidth/2;
  const questionY=top+32;
  const questionHeight=wide?80:68;
  const titleY=questionY+questionHeight+8;
  const titleBottom=wide?355:artY-19;
  target.lineJoin='round';
  target.strokeStyle='#190638';
  target.lineWidth=8;
  fitBlock(target,session.config.question,cx,questionY,textWidth,questionHeight,wide?34:47,700,'white',true);
  target.translate(cx,(titleY+titleBottom)/2);
  target.rotate(-.035);
  target.transform(1,0,-.08,1,0,0);
  target.shadowColor='#180539';
  target.shadowOffsetY=8;
  target.lineWidth=12;
  const room=titleBottom-titleY;
  fitBlock(target,frame.title??winner??'It’s a tie',0,-room/2,textWidth-12,room,title,800,'#ffed36',true);
  target.restore();
  target.save();
  const qrSize=Math.min(qr.width,wide?120:148);
  const textX=x+qrSize+24;
  target.fillStyle='#180531';
  target.beginPath();
  target.roundRect(x-14,footer-12,textWidth+28,qrSize+24,26);
  target.fill();
  target.imageSmoothingEnabled=false;
  target.drawImage(qr,x,footer,qrSize,qrSize);
  line(target,'See the spin',textX,footer+qrSize/2-2,textWidth-qrSize-32,wide?34:54,750,'white');
  line(target,'spin.loftwah.com',textX,footer+qrSize/2+(wide?31:43),textWidth-qrSize-32,wide?23:34,650,'#68fff1');
  target.restore();
}

async function loadSpinMark() {
  const logo = new Image();
  logo.src = spinBrandFiles.mark;
  try { await logo.decode(); } catch { return null; }
  return logo;
}

export async function renderSpinPoster(session, link, style) {
  let mark;
  const assets = Promise.allSettled([
    loadSpinMark().then(logo => { mark = logo; }),
    document.fonts.load('650 38px Space'),
    loadSpinChoiceIcons(session.config.entries),
  ]);
  // The title and wheel labels work even when optional artwork is slow.
  let timeout;
  await Promise.race([assets, new Promise(resolve => { timeout = setTimeout(resolve, 350); })]);
  clearTimeout(timeout);

  const output = makeCanvas(...sizes[style]);
  const wheel = makeCanvas(960, 960);
  const settled = session.winner < 0 ? session.rounds.at(-1).winner : session.winner;
  const slots = new URL(link).searchParams.get('display') === 'slots';
  if (slots) {
    paintSlots(wheel,session.config.entries,{winner:session.winner,tie:session.winner < 0});
  } else paintSpinWheel(wheel, session.config.entries, winnerAngle(settled, session.config.entries.length), { winner: session.winner });
  const qr = replayQr(link);
  composition(output, wheel.canvas, session, qr, style, {slots}, mark);
  return output.canvas;
}

export async function encodeSpinPng(canvas) {
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Image export did not finish.');
  return blob;
}

export async function renderSpinVideo(session, link, reduced, audio) {
  const slots = new URL(link).searchParams.get('display') === 'slots';
  const audioType = audio ? replayVideoType(true) : '';
  const mimeType = audioType || replayVideoType();
  if (!mimeType) throw new Error('This browser can’t make a video. Try saving the story image.');
  if (document.hidden) throw new Error('Keep this tab open while Spin makes the video.');
  const output = makeCanvas(...sizes.story);
  const wheel = makeCanvas(560, 560);
  const [mark] = await Promise.all([loadSpinMark(), document.fonts.ready, loadSpinChoiceIcons(session.config.entries)]);
  const qr = replayQr(link);
  const rounds = session.rounds.slice(-3);
  const length = session.config.entries.length;
  const introMs = 1250;
  const roundMs = spinDuration + 510;
  const holdMs = 2100;
  const end = introMs + rounds.length * roundMs;
  const duration = end + holdMs;
  const chunks = [];
  const stream = output.canvas.captureStream(30);
  let recorder;
  let silentInput;
  let frameId;
  let timer;
  try {
    const destination = audioType && audio.state === 'running' ? audio.createMediaStreamDestination() : null;
    if (destination) {
      // A silent source starts the audio timeline before the first tick or chime.
      silentInput = audio.createConstantSource();
      silentInput.offset.value = 0;
      silentInput.connect(destination);
      silentInput.start();
      stream.addTrack(destination.stream.getAudioTracks()[0]);
    }
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_200_000 });
    const stopped = new Promise((resolve, reject) => {
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = resolve;
      recorder.onerror = () => reject(new Error('Video recording stopped early. Try the story PNG.'));
    });
    // Listen while drawing so a recorder error ends the export immediately.
    recorder.start();
    const drawing = new Promise((resolve, reject) => {
      const startedAt = performance.now();
      let lastTick = -Infinity;
      let lastTooth = -Infinity;
      let lastKnock = -Infinity;
      let announced = false;
      // The detached wheel belongs to this recording. Reuse its pixels during still
      // frames, but keep composing every frame for the recorder and audio clock.
      let lastWheel;
      wheel.canvas.addEventListener('contextrestored', () => { lastWheel = null; });
      let stops = 0;
      timer = setTimeout(() => reject(new Error('Keep this tab open while Spin makes the video.')), duration + 3500);
      function draw(now) {
        const elapsed = Math.max(0, now - startedAt);
        let angle = 0;
        let frame = {};
        let winner = -1;
        let bend = 0;
        let motion;
        if (elapsed < introMs) {
          frame = { title: 'Watch the spin', note: session.config.bestOf === 1 ? 'Single spin' : `${spinModeLabel(session.config.bestOf)} · Recorded rounds` };
        } else if (elapsed < end) {
          const index = Math.floor((elapsed - introMs) / roundMs);
          const round = rounds[index];
          const start = index ? winnerAngle(rounds[index - 1].winner, length) : 0;
          const final = winnerAngle(round.winner, length);
          const progress = reduced ? 1 : Math.min(1, (elapsed - introMs - index * roundMs) / spinDuration);
          if (slots) {
            motion = { from: rounds[index-1]?.winner ?? -1, target:round.winner, progress };
            while (stops < (index+1)*3 && (stops < index*3 || progress >= reelStops[stops%3])) {
              if (destination && !reduced && stops >= index*3) reelStop(audio,destination,stops%3);
              stops++;
            }
          }
          angle = progress === 1 ? final : spinAngleAt(start, spinDistance(start, final), progress);
          const tooth = spinDetent(angle, length);
          if (progress < 1 && tooth !== lastTooth) {
            lastTooth = tooth;
            lastKnock = elapsed;
            if (destination && elapsed - lastTick >= 43) {
              spinClick(audio, destination, .54 + .46 * progress);
              lastTick = elapsed;
            }
          }
          if (progress === 1) winner = round.winner;
          else bend = -.23 * Math.max(0, 1 - (elapsed - lastKnock) / 76);
          frame = {
            title: progress === 1 ? session.config.entries[winner] : `Round ${round.index + 1}`,
            note: progress === 1 ? `Round ${round.index + 1} result` : slots ? 'Reels spinning' : 'Wheel spinning',
          };
        } else {
          angle = winnerAngle(session.winner < 0 ? session.rounds.at(-1).winner : session.winner, length);
          winner = session.winner;
          if (destination && !announced) spinChime(audio, destination);
          announced = true;
        }
        if (slots) paintSlots(wheel,session.config.entries,{winner,motion,tie:elapsed>=end && winner<0});
        else if (winner < 0 || !lastWheel || lastWheel.angle !== angle || lastWheel.winner !== winner ||
          lastWheel.bend !== bend || lastWheel.skin !== skin || wheel.isContextLost?.()) {
          paintSpinWheel(wheel, session.config.entries, angle, { winner, bend });
          lastWheel = { angle, winner, bend, skin };
        }
        composition(output, wheel.canvas, session, qr, 'story', {...frame,slots}, mark);
        if (elapsed < duration) frameId = requestAnimationFrame(draw);
        else resolve();
      }
      frameId = requestAnimationFrame(draw);
    });
    await Promise.race([drawing, stopped]);
    if (recorder.state === 'recording') recorder.stop();
    await stopped;
    const blob = new Blob(chunks, { type: recorder.mimeType });
    if (!blob.size) throw new Error('Video recording came back empty. Try the story PNG.');
    return { blob, extension: recorder.mimeType.includes('mp4') ? 'mp4' : 'webm' };
  } finally {
    clearTimeout(timer);
    cancelAnimationFrame(frameId);
    if (recorder?.state === 'recording') recorder.stop();
    if (silentInput) {
      silentInput.stop();
      silentInput.disconnect();
    }
    for (const track of stream.getTracks()) track.stop();
  }
}

export async function inviteStory(art,link,question,entries){
  if(art)try{await art.decode();}catch{art=null;}
  const ctx=makeCanvas(1080,1920);
  burst(ctx,540,912,new URL(link).searchParams.get('display')==='slots');
  ctx.fillStyle='#170639ec';
  ctx.beginPath();
  ctx.roundRect(32,178,1016,1500,46);
  ctx.fill();
  line(ctx,'SPIN  /  '+(new URL(link).searchParams.get('display')==='slots'?'SLOTS':'WHEEL'),64,263,940,46,900,'#68fff1');
  fitBlock(ctx,question,64,300,950,318,106,900,'white');
  if(art) ctx.drawImage(art,0,666,1080,567);
  else {
    const wheel=makeCanvas(1080,1080);
    if(new URL(link).searchParams.get('display')==='slots')paintSlots(wheel,entries);
    else paintSpinWheel(wheel,entries);
    ctx.drawImage(wheel.canvas,200,616,680,680);
  }
  if(link.length>213){
    line(ctx,'Your turn',92,1460,900,94,900,'#fff33e');
    line(ctx,'Open my link to play',92,1560,900,56,700,'white');
    return ctx.canvas;
  }
  const qr=replayQr(link);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(qr,92,1330,304,304);
  line(ctx,'Your turn',464,1500,560,92,900,'#fff33e');
  line(ctx,'Scan to play',464,1577,560,52,700,'white');
  return ctx.canvas;
}
