import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
test('Studio file browsing stays in Share and private requests stay in Studio',()=>{
  for(const file of readdirSync('src',{recursive:true}).filter(x=>/\.(astro|tsx?)$/.test(x))){
    assert.doesNotMatch(readFileSync('src/'+file,'utf8'),/media\.loftwah\.com\/(?:studio)?\?media=all/,file);
  }
  const source=readFileSync('src/pages/share/library/studio.astro','utf8');
  assert.match(source,/https:\/\/media\.loftwah\.com\/share-source/);
  assert.doesNotMatch(source,/api\/library|api\/assets|localStorage|\.get\('q'\)/);
  assert.match(source,/private, no-store/);
  assert.match(readFileSync('src/components/VideoCatalogue.astro','utf8'),/\/share\/library\/studio\?kind=video/);
});
