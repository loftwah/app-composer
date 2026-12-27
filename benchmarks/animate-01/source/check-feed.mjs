// Run beside index.html in a scratch copy after embed.py and score.py.
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pipeline} from 'node:stream/promises';
import {once} from 'node:events';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const {chromium} = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel:'chrome'});
mkdirSync('outputs',{recursive:true});
try {
  for (const [name,format] of [['square','1:1'],['feed','4:5']]) {
    let baseline;
    for (const revision of ['original','aligned']) {
      const start = performance.now();
      const page = await browser.newPage({offline:true});
      await page.goto(new URL('index.html?format='+format+'&receipt='+revision, import.meta.url).href);
      await page.waitForFunction(() => window.renderFrame !== undefined);
      const file = 'outputs/'+name+'-'+revision;
      assert.ok(!existsSync(file+'.mp4') && !existsSync(file+'.json'),'Use a fresh scratch directory');
      const encoder = spawn('ffmpeg',[
        '-v','error','-n','-f','image2pipe','-framerate','30','-i','pipe:0','-i','score.wav',
        '-map','0:v','-map','1:a','-c:v','libx264','-threads','2','-preset','fast','-crf','16',
        '-pix_fmt','yuv420p','-af','loudnorm=I=-16:TP=-2:LRA=9','-ar','48000','-c:a','aac',
        '-b:a','160k','-t','15','-movflags','+faststart',file+'.mp4'
      ],{stdio:['pipe','ignore','inherit']});
      const ended = once(encoder,'close');
      const hashes = [];
      async function* frames() {
        for (let n=0;n<450;n++) {
          const png = Buffer.from(await page.evaluate(frame => {
            window.renderFrame(frame/30);
            return document.querySelector('canvas').toDataURL().split(',')[1];
          },n),'base64');
          hashes.push(createHash('sha256').update(png).digest('hex'));
          yield png;
        }
      }
      const [[status]] = await Promise.all([ended,pipeline(frames(),encoder.stdin)]);
      assert.equal(status,0);
      writeFileSync(file+'.json',JSON.stringify(hashes));
      if (baseline) {
        assert.deepEqual(hashes.slice(0,300),baseline.slice(0,300));
        assert.ok(hashes.slice(300).every((hash,n)=>hash!==baseline[n+300]));
      } else baseline = hashes;
      console.log(browser.version(),file,Math.round(performance.now()-start),new Set(hashes).size);
      await page.close();
    }
  }
} finally { await browser.close(); }
