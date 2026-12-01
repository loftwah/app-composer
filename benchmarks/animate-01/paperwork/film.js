const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const width = 1080;
const height = 1920;
canvas.width = width;
canvas.height = height;

const palette = {
  paper: '#f3ead8', ink: '#261c19', secondary: '#655044',
  rule: '#bda18b', red: '#a42b1b', orange: '#ff6a19',
};
const beats = [
  { headline: ['Open', 'a PDF.'], caption: 'Try it with the sample form.' },
  { headline: ['Write', 'on it.'], caption: 'Pick Text and click a spot.' },
  { headline: ['Keep', 'the PDF.'], caption: 'Save a copy with your note.' },
];

function block(x, y, w, h, color, radius = 0) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function type(line, x, y, size, weight = 600, color = palette.ink) {
  ctx.font = weight + ' ' + size + 'px Paper';
  ctx.fillStyle = color;
  ctx.fillText(line, x, y);
}

function crop(img, source, x, y, w, radius = 16) {
  const h = w * source[3] / source[2];
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.shadowColor = '#38221426';
  ctx.shadowOffsetY = 12;
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.clip();
  ctx.drawImage(img, ...source, x, y, w, h);
  ctx.restore();
}

const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => 1 - (1 - clamp(n)) ** 3;
const imageFiles = ['sample.png', 'edit.png', 'finished-1.png'];
const load = async name => {
  const image = new Image();
  image.src = assets[name];
  await image.decode();
  return image;
};

async function prepare() {
  const [home, edit, pdf] = await Promise.all(imageFiles.map(load));
  const font = await new FontFace('Paper', 'url(' + assets['SpaceGrotesk.ttf'] + ')', {
    weight: '300 700',
  }).load();
  document.fonts.add(font);

  window.TIMELINE = { width, height, fps: 30, frames: 450 };
  window.renderFrame = time => {
    const beat = Math.min(2, Math.floor(time / 5));
    const elapsed = time - beat * 5;
    const entrance = 1 - ease(elapsed / 0.48);
    const drift = 1 - ease(elapsed / 0.72);

    block(0, 0, width, height, palette.paper);
    for (let y = 142; y < 1740; y += 35) {
      block(67, y, 946, 1, '#e6d5bf');
    }
    block(77, 73, 28, 28, palette.red, 2);
    block(83, 79, 16, 16, palette.paper, 1);
    block(86, 82, 3, 10, palette.red);
    block(86, 89, 10, 3, palette.red);
    type('PAPERWORK', 122, 101, 37, 700, palette.red);

    for (let i = 0; i < beats.length; i++) {
      const x = 758 + 83 * i;
      block(x, 88, 68, 8, '#d4bdab', 4);
      block(x, 88, 68 * clamp((time - i * 5) / 5), 8, palette.red, 4);
    }

    ctx.save();
    ctx.translate(-34 * entrance, 0);
    const current = beats[beat];
    type(current.headline[0], 73, 278, 139, 700);
    type(current.headline[1], 73, 421, 139, 700);
    ctx.restore();

    ctx.save();
    ctx.translate(0, 35 * drift);
    if (beat === 0) {
      crop(home, [22, 285, 496, 207], 76, 512, 928);
      crop(home, [22, 529, 496, 327], 76, 936, 928);
    } else if (beat === 1) {
      crop(edit, [0, 43, 540, 153], 76, 523, 928);
      crop(edit, [41, 656, 465, 171], 76, 822, 928);
      const x = 76 + (270 - 41) * 928 / 465;
      const y = 822 + (787 - 656) * 928 / 465;
      block(x, y, 269 * ease((elapsed - .42) / .55), 7, palette.red, 3);
    } else {
      const reveal = ease((elapsed - .25) / 1.15);
      crop(pdf, [36, 39, 663, 595], 76, 511, 928);
      crop(pdf, [45, 833, 629, 179], 76, 1159 - 34 * reveal, 928);
      const x = 76 + (370 - 45) * 928 / 629;
      const y = 1159 - 34 * reveal + (897 - 833) * 928 / 629;
      block(x, y, 273 * reveal, 6, palette.red, 3);
      type('Garden form-completed.pdf', 91, 1485, 38, 600, palette.secondary);
    }
    ctx.restore();

    block(77, 1610, 926, 3, palette.rule);
    type(current.caption, 77, 1701, 53, 600);
    const footer = beat === 2 ? 'PAPERWORK.LOFTWAH.COM' : 'THE RIVERBANK GARDEN FORM';
    type(footer, 77, 1825, 33, 700, palette.red);
    if (beat === 2) block(934, 1791, 70, 42, palette.orange, 2);
  };
  window.renderFrame(0);
}

prepare().catch(error => console.error(error));
