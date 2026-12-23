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
