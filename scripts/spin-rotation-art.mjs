// Run with Playwright Chromium. All lettering and vector shapes are rendered together.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as icons from 'lucide-react';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { rotations } from '../src/lib/spin-rotation.mjs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const glyphs = {
  'comfort-tv': 'Tv',
  sitcoms: 'Sofa',
  'cult-comedy': 'Popcorn',
  'tech-films': 'Terminal',
  statham: 'CarFront',
  'final-destination': 'RollerCoaster',
  'midnight-films': 'MoonStar',
  'animation-night': 'WandSparkles',
  'page-to-screen': 'Clapperboard',
  'comedy-clips': 'Laugh',
  'out-of-context': 'Scissors',
  electro: 'AudioLines',
  'bass-lines': 'Speaker',
  'rap-rotation': 'BoomBox',
  'beat-starter': 'Drum',
  malo: 'Disc3',
  'album-pick': 'DiscAlbum',
  'aux-cord': 'CassetteTape',
  'pop-crossing': 'Headphones',
  'study-sounds': 'Coffee',
  quakeworld: 'Map',
  'retro-games': 'Joystick',
  multiplayer: 'Gamepad2',
  roblox: 'Boxes',
  'score-attack': 'Trophy',
  'arcade-build': 'Bot',
  'anime-club': 'Sparkles',
  'fan-night': 'Heart',
  sketchbook: 'PencilRuler',
  'con-day': 'Tickets',
  'japan-day': 'TrainFront',
  'sing-along': 'MicVocal',
  together: 'HandHeart',
  'channel-surf': 'TvMinimalPlay',
  'rabbit-hole': 'Rabbit',
  bookshelf: 'BookOpen',
};
const folder = 'public/campaign/spin/rotation';
const base = 'https://composer.loftwah.com';
const catalogue = 'src/lib/spin-share-20261127.json';
const records = JSON.parse(readFileSync(catalogue)).filter(
  (c) => !c.id.startsWith('composer-spin-rotation-'),
);
mkdirSync(folder, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  let index = 0;
  const manifest = [];
  for (const [tag, , rows] of rotations)
    for (const [id, label, question, entries] of rows) {
      const icon = renderToStaticMarkup(
        createElement(icons[glyphs[id]], { size: 260, strokeWidth: 2.1, color: '#160b34' }),
      );
      const thumbUrl = base + '/campaign/spin/rotation/' + id + '.webp';
      const url = base + '/campaign/spin/rotation/' + id + '.jpg';
      const link = 'https://spin.loftwah.com/?preset=' + id;
      const images = await page.evaluate(
        async ({ icon, label, index, count }) => {
          const canvas = document.createElement('canvas');
          canvas.width = 1200;
          canvas.height = 630;
          const c = canvas.getContext('2d');
          const ink = '#160b34',
            white = '#fff';
          const [bg, light, accent] = [
            ['#3724ab', '#7441ee', '#cbff30'],
            ['#d40d65', '#ff4c96', '#51ffea'],
            ['#006575', '#00baad', '#ffdc30'],
            ['#134fc2', '#0f9ffe', '#ff94da'],
            ['#8720bc', '#d046ef', '#fff737'],
            ['#d5330e', '#ff692e', '#59ffe9'],
          ][index % 6];
          const circle = (x, y, r, color) => {
            c.fillStyle = color;
            c.beginPath();
            c.arc(x, y, r, 0, Math.PI * 2);
            c.fill();
          };
          function burst(n, r1, r2, color) {
            c.beginPath();
            for (let i = 0; i < n * 2; i++) {
              const a = (i * Math.PI) / n,
                r = i % 2 ? r1 : r2;
              c.lineTo(r * Math.cos(a), r * Math.sin(a));
            }
            c.closePath();
            c.fillStyle = color;
            c.fill();
          }
          c.fillStyle = bg;
          c.fillRect(0, 0, 1200, 630);
          c.save();
          c.translate(932, 310);
          c.rotate(index * 0.21);
          burst(26, 258, 2400, light);
          c.restore();
          for (let x = 0; x < 1200; x += 14)
            for (let y = 0; y < 630; y += 14)
              circle(x, y, 1.2 + (2.6 * Math.abs(y - 315)) / 315, '#14073038');
          c.save();
          c.translate(940, 314);
          c.rotate(index % 2 ? 0.17 : -0.17);
          burst(16, 191, 288, ink);
          burst(16, 176, 268, accent);
          circle(0, 7, 191, ink);
          circle(0, 0, 177, white);
          const img = new Image();
          img.src = 'data:image/svg+xml,' + encodeURIComponent(icon);
          await img.decode();
          c.drawImage(img, -126, -126, 252, 252);
          c.restore();
          c.save();
          c.translate(60, 70);
          c.rotate(-0.052);
          const stamp = (text, y, fill, color) => {
            c.font = '900 34px Arial';
            const w = c.measureText(text).width + 54;
            c.fillStyle = ink;
            c.fillRect(-5, y - 5, w + 10, 78);
            c.fillStyle = fill;
            c.fillRect(0, y, w, 64);
            c.fillStyle = color;
            c.fillText(text, 26, y + 44);
          };
          stamp('SPIN  /  MAESTRO', 10, ink, white);
          stamp(count + ' CHOICES', 440, accent, ink);
          const words = label.toUpperCase().split(' ');
          let lines = [words.join(' ')];
          c.font = '1000 120px Arial';
          if (words.length > 1) {
            const splits = words
              .slice(1)
              .map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
            const widest = (pair) => Math.max(...pair.map((t) => c.measureText(t).width));
            lines = splits.sort((a, b) => widest(a) - widest(b))[0];
          }
          c.lineJoin = 'round';
          lines.forEach((text, i) => {
            c.save();
            c.translate(0, 304 + (i - (lines.length - 1) / 2) * 137);
            c.font = '1000 150px Arial';
            c.scale(Math.min(1.1, 620 / c.measureText(text).width), 1);
            c.strokeStyle = ink;
            c.lineWidth = 25;
            c.strokeText(text, 0, 10);
            c.strokeText(text, 0, 0);
            c.fillStyle = i ? accent : white;
            c.fillText(text, 0, 0);
            c.restore();
          });
          c.restore();
          const thumb = document.createElement('canvas');
          thumb.width = 600;
          thumb.height = 315;
          thumb.getContext('2d').drawImage(canvas, 0, 0, 600, 315);
          return [canvas.toDataURL('image/jpeg', 0.9), thumb.toDataURL('image/webp', 0.87)];
        },
        { icon, label, index: index++, count: entries.length },
      );
      const [jpg, webp] = images.map((data) => Buffer.from(data.split(',')[1], 'base64'));
      writeFileSync(folder + '/' + id + '.jpg', jpg);
      writeFileSync(folder + '/' + id + '.webp', webp);
      const sha256 = createHash('sha256').update(jpg).digest('hex');
      manifest.push({ id, label, sha256 });
      records.push({
        id: 'composer-spin-rotation-' + id,
        project: 'app-composer',
        title: label + ' · Spin',
        visibility: 'public',
        reuse: 'unconfirmed',
        credit: 'Maestro · Lucide icons',
        alt: label + ' · ' + entries.length + ' choices · Spin by Maestro',
        description: question,
        caption: question + ' ' + link,
        tags: ['spin', 'app-composer', tag, id],
        use: 'social',
        stage: 'share poster',
        kind: 'editorial composition',
        reviewedAt: '2026-12-14',
        projectUrl: link,
        shareUrl: base + '/share?tag=spin',
        sourceUrl: base + '/campaign/spin/rotation/artwork.json',
        thumbnailUrl: thumbUrl,
        thumbnailWidth: 600,
        thumbnailHeight: 315,
        previewUrl: url,
        original: { url, label, width: 1200, height: 630, sha256, version: 'spin-rotation-20261214' },
        formats: [],
      });
    }
  writeFileSync(folder + '/artwork.json', JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(catalogue, JSON.stringify(records, null, 2) + '\n');
} finally {
  await browser.close();
}
