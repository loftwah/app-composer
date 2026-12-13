import { isSpinBrand, spinChoiceIcon } from './spin-art.mjs';

export const turn = 2 * Math.PI;
export const winnerAngle = (winner, count) => -winner * turn / count;
export const spinDuration = 1510;

const ink = '#190f34';
const paper = '#fff';
const orange = '#fc5b05';
export const spinSectorColours = ['#ffca00', '#00d7a7', '#a982ff', '#4bb9ff', '#ff78b5', '#ff8b46'];

const wrap = angle => ((angle % turn) + turn) % turn;
const teeth = count => Math.max(18, count);

export function spinDistance(start, target, direction = 1) {
  return direction * (4 * turn + wrap((target - start) * direction));
}

export function spinAngleAt(start, distance, progress) {
  return start + distance * (1 - (1 - progress) ** 3.5);
}

export function spinDetent(angle, count) {
  return Math.floor(angle / turn * teeth(count));
}

function disc(context, x, y, radius, fill, stroke, width = 1) {
  context.beginPath();
  context.arc(x, y, radius, 0, turn);
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = width;
    context.stroke();
  }
}

function shortLabel(context, label, width) {
  if (context.measureText(label).width <= width) return label;
  const glyphs = Array.from(label);
  while (glyphs.length > 1 && context.measureText(glyphs.join('') + '…').width > width) glyphs.pop();
  return glyphs.join('') + '…';
}

function paintPointer(context, bend) {
  context.save();
  context.translate(0, -270);
  context.rotate(bend);
  context.lineJoin = 'round';
  context.beginPath();
  context.moveTo(-27, 0);
  context.lineTo(27, 0);
  context.lineTo(23, 22);
  context.lineTo(0, 58);
  context.lineTo(-23, 22);
  context.closePath();
  context.fillStyle = orange;
  context.fill();
  context.strokeStyle = ink;
  context.lineWidth = 6;
  context.stroke();
  disc(context, 0, 12, 8, paper, ink, 3);
  disc(context, 0, 12, 3, ink);
  context.restore();
}

export function paintSpinWheel(context, labels, angle = 0, { winner = -1, bend = 0, shade = true } = {}) {
  if (!context) return;
  const choices = labels.length > 1 ? labels : ['Add choices', 'Make a wheel'];
  const count = choices.length;
  const spacing = turn / count;
  const radius = 222;
  const pegs = teeth(count);
  const scale = context.canvas.width / 560;
  context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  context.save();
  context.scale(scale, scale);
  context.translate(280, 280);

  disc(context, 0, 9, 254, '#100827');
  disc(context, 0, 0, 253, '#653de0', ink, 5);
  disc(context, 0, 0, 249, ink, '#d6caff', 3);
  disc(context, 0, 0, 225, paper);
  for (let index = 0; index < pegs; index++) {
    const bearing = angle - Math.PI / 2 + index * turn / pegs;
    const x = Math.cos(bearing) * 236;
    const y = Math.sin(bearing) * 236;
    const light = Math.cos(bearing * 3 + angle) > -.25;
    const size = Math.min(7, 590 / pegs);
    disc(context, x, y, size + 2, light ? '#ff993c' : '#583fa0');
    disc(context, x, y, size, light ? paper : '#ad87ff');
    if (pegs < 45) {
      context.save();
      context.rotate(bearing + Math.PI / pegs);
      context.fillStyle = '#7761b9';
      context.fillRect(234, -6, 4, 12);
      context.restore();
    }
  }

  const sheen = context.createRadialGradient(0, 0, 60, 0, 0, radius);
  sheen.addColorStop(0, '#23004744');
  sheen.addColorStop(.4, '#ffffff00');
  sheen.addColorStop(.86, '#ffffff16');
  sheen.addColorStop(1, '#27064636');
  const labelSize = count < 5 ? 31 : count < 13 ? 23 : count < 29 ? 18 : 13;
  for (const [index, label] of choices.entries()) {
    const bearing = angle - Math.PI / 2 + index * spacing;
    const first = bearing - spacing / 2;
    const last = bearing + spacing / 2;
    const surface = spinSectorColours[index % spinSectorColours.length];
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, radius, first, last);
    context.closePath();
    context.fillStyle = surface;
    context.fill();
    context.fillStyle = sheen;
    context.fill();
    context.save();
    context.clip();
    disc(context, 0, 0, radius, null, '#ffffff65', 19);
    disc(context, 0, 0, 87, '#17063915');
    context.save();
    context.rotate(bearing);
    context.fillStyle = '#ffffff26';
    context.beginPath();
    context.moveTo(61, 0);
    context.lineTo(radius, -29);
    context.lineTo(radius, -14);
    context.closePath();
    context.fill();
    context.restore();
    context.restore();
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, radius, first, last);
    context.closePath();
    // Keep numbers legible on dense wheels and put the mark inside the label.
    if (count >= 7 && count !== 8 && count <= 24 && isSpinBrand(label)) {
      const mark = spinChoiceIcon(label);
      if (mark) {
        const size = count <= 12 ? 32 : 24;
        const distance = count <= 12 ? 83 : 123;
        context.save();
        context.clip();
        context.drawImage(mark, Math.cos(bearing)*distance-size/2, Math.sin(bearing)*distance-size/2, size, size);
        context.restore();
      }
    }
    const icon = count <= 6 ? spinChoiceIcon(label) : null;
    if (icon) {
      const artSize = count <= 3 ? 78 : 52;
      const artRadius = count <= 3 ? 144 : 151;
      const x = Math.cos(bearing) * artRadius;
      const y = Math.sin(bearing) * artRadius;
      context.save();
      context.clip();
      context.drawImage(icon, x - artSize / 2, y - artSize / 2 - 8, artSize, artSize);
      context.restore();
    }
    context.lineWidth = count>60?1:2.8;
    context.strokeStyle = ink;
    context.stroke();

    if (shade && winner >= 0 && index !== winner) {
      context.fillStyle = 'rgba(29,28,37,.29)';
      context.fill();
    }
    if (index === winner) {
      context.beginPath();
      context.arc(0, 0, radius - 8, first + spacing * .07, last - spacing * .07);
      context.strokeStyle = paper;
      context.lineWidth = 7;
      context.lineCap = 'round';
      context.stroke();
      context.lineCap = 'butt';
    }

    // Paint labels after the dividers and avoid crowded body text on large wheels.
    if(count>40 && index!==winner && index%Math.ceil(count/24)!==0) continue;
    const labelRadius = count < 5 ? 145 : count > 40 && index===winner ? 145 : count > 12 ? 184 : 161;
    context.save();
    context.translate(Math.cos(bearing) * labelRadius, Math.sin(bearing) * labelRadius);
    const sticker = count===8 && spinChoiceIcon(label);
    if(sticker){
      context.drawImage(sticker,-18,-40,36,36);
      context.fillStyle=paper;
      context.beginPath();
      context.roundRect(-49,0,98,41,7);
      context.fill();
      context.lineWidth=2;
      context.strokeStyle=ink;
      context.stroke();
      context.textAlign='center';
      context.textBaseline='middle';
      context.fillStyle=ink;
      context.font='800 18px system-ui, sans-serif';
      const words=label.split(' ');
      let split=0;
      for(let i=1;i<words.length;i++){
        if(Math.abs(words.slice(0,i).join(' ').length-label.length/2)<Math.abs(words.slice(0,split).join(' ').length-label.length/2))split=i;
      }
      if(split && context.measureText(label).width>92){
        context.fillText(words.slice(0,split).join(' '),0,11,92);
        context.fillText(words.slice(split).join(' '),0,30,92);
      }else context.fillText(label,0,21,92);
      context.restore();
      continue;
    }
    if (count > 6 && count <= 12) context.rotate(Math.cos(bearing) < 0 ? bearing + Math.PI : bearing);
    context.fillStyle = ink;
    context.font = `750 ${labelSize}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    if (icon) {
      context.translate(0, count <= 3 ? 43 : 37);
      const maxWidth = count < 5 ? 174 : 106;
      context.font = `800 ${count < 5 ? 22 : 18}px system-ui, sans-serif`;
      // Keep both halves of a venue name visible on the small wheels.
      let lines = [shortLabel(context, label, maxWidth)];
      if (count < 5 && lines[0] !== label) {
        const words = label.split(' ');
        let best = Infinity;
        for (let i = 1; i < words.length; i++) {
          const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
          const width = Math.max(...pair.map(text => context.measureText(text).width));
          if (width < best) {
            best = width;
            lines = pair;
          }
        }
      }
      const pill = Math.min(maxWidth, Math.max(...lines.map(text => context.measureText(text).width))) + 20;
      const height = lines.length === 2 ? 54 : 32;
      context.fillStyle = paper;
      context.beginPath();
      if (context.roundRect) context.roundRect(-pill / 2, -height / 2, pill, height, 7);
      else context.rect(-pill / 2, -height / 2, pill, height);
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = ink;
      context.stroke();
      context.fillStyle = ink;
      lines.forEach((text, i) => context.fillText(text, 0, (i - (lines.length - 1) / 2) * 24, maxWidth));
      context.restore();
      continue;
    }
    if (count > 12) {
      context.fillText(String(index + 1), 0, 0);
    } else {
      const maxWidth = count < 5 ? 158 : count <= 6 ? 126 : 111;
      if (count < 5 && context.measureText(label).width > maxWidth) {
        const words = label.split(/\s+/);
        let lines = [label];
        let widest = context.measureText(label).width;
        for (let i = 1; i < words.length; i++) {
          const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
          const width = Math.max(...pair.map(line => context.measureText(line).width));
          if (width < widest) {
            widest = width;
            lines = pair;
          }
        }
        const size = Math.max(21, Math.floor(labelSize * Math.min(1, maxWidth / widest)));
        context.font = `750 ${size}px system-ui, sans-serif`;
        lines.forEach((line, i) => context.fillText(shortLabel(context, line, maxWidth), 0, (i - (lines.length - 1) / 2) * size * 1.08));
      } else {
        context.fillText(shortLabel(context, label, maxWidth), 0, 0);
      }
    }
    context.restore();
  }

  disc(context, 0, 6, 60, ink);
  disc(context, 0, 0, 59, winner >= 0 ? '#ffdc10' : paper, ink, 5);
  disc(context, 0, 0, 48, '#be3600', ink, 4);
  disc(context, 0, -5, 44, orange);
  context.save();
  context.rotate(angle);
  context.beginPath();
  context.moveTo(10, -35);
  context.lineTo(-24, 4);
  context.lineTo(-4, 4);
  context.lineTo(-12, 30);
  context.lineTo(25, -12);
  context.lineTo(5, -12);
  context.closePath();
  context.lineJoin = 'round';
  context.strokeStyle = ink;
  context.lineWidth = 6;
  context.stroke();
  context.fillStyle = paper;
  context.fill();
  context.restore();
  paintPointer(context, bend);
  context.restore();
}
