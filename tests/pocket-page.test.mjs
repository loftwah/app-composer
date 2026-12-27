import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pocketPage} from '../src/lib/pocket-page.ts';

const page = {title:'</title><script>1</script>', intro:'A & B\nFriday', theme:'midnight', notes:'secret'};
test('only visitor fields travel and markup stays text', () => {
 const html = pocketPage(page,[{title:'<img>', url:'https://example.org/?a=b&c=d'}]);
 assert.doesNotMatch(html, /<script|<img|secret/);
 assert.match(html, /A &amp; B\nFriday/);
 assert.match(html, /href="https:\/\/example.org\/\?a=b&amp;c=d"/);
 assert.match(html, /default-src 'none'/);
});
test('reject active URLs and embedded logins', () => {
 for(const url of ['javascript:alert(1)','https://a:b@example.org'])
  assert.throws(()=>pocketPage(page,[{title:'Go',url}]));
});
import {recoverPocketPage} from '../src/lib/pocket-page.ts';
test('recover only displayed content from both themes without parsing a document',()=>{
 for(const theme of ['daylight','midnight']){
  const config={title:'<b> &lt; " &',intro:'hi\n世界',theme};
  for(const cards of [[],[{title:'&lt; "go"',url:'https://example.org/?a=b&c=d'}]]){
   const text=pocketPage(config,cards);
   assert.deepEqual(recoverPocketPage(text),{config,cards});
   for(const changed of [text+'<script>',text.slice(1),text.replace('hi','bye').replace('default-src','img-src'),text.replace('<main>','<img src="x"><main>')])
    assert.throws(()=>recoverPocketPage(changed));
  }
 }
});
test('refuse disguised hosts and unsafe destinations',()=>{
 const html=pocketPage(page,[{title:'Go',url:'https://example.org/'}]);
 for(const changed of [html.replace('example.org/','evil.org/'),html.replace('https://','http://')])
  assert.throws(()=>recoverPocketPage(changed));
});
test('only an embedded PNG travels with an illustrated page',()=>{
 const picture={png:'data:image/png;base64,iVBORw0KGgo'+'A'.repeat(69000),alt:'<img> "hello" & tea'};
 const html=pocketPage(page,[],picture);
 assert.deepEqual(recoverPocketPage(html).picture,picture);
 assert.match(html,/img-src data:;/);
 assert.match(html,/alt="&lt;img&gt; &quot;hello&quot; &amp; tea"/);
 for(const png of ['https://example.org','data:image/svg+xml;base64,iVBORw0KGgoA',picture.png+'" onload="1'])
  assert.throws(()=>recoverPocketPage(html.replace(picture.png,png)));
 assert.throws(()=>recoverPocketPage(html+'<script>'));
});

test('offline clues reopen without scripts, hidden settings or changed answers',()=>{
 const trail='First & second?|<script> & "yes"\nLast?|One | two';
 const html=pocketPage(page,[],undefined,trail);
 assert.doesNotMatch(html, /<script|secret/);
 assert.equal(recoverPocketPage(html).trail,trail);
 assert.throws(()=>recoverPocketPage(html.replace('<div>', '<div onclick="bad()">')));
 for(const bad of ['Question','|answer','question| ',Array(13).fill('a|b').join('\n')])
  assert.throws(()=>pocketPage(page,[],undefined,bad));
});
