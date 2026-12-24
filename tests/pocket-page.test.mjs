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
