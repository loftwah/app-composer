import test from 'node:test';
import assert from 'node:assert/strict';
import { programmePage } from '../src/lib/programme-page.ts';
import { contentPatternSample } from '../lib/content-model/patterns.mjs';

const gig = contentPatternSample('programmes');

test('The poster keeps the gig day and running order and includes the access directions', () => {
  const html = programmePage(gig);
  assert.match(html, /datetime="2028-03-03">Friday, 3 March 2028/);
  assert.match(html, /7 pm[\s\S]*Lantern Tape[\s\S]*Courtyard[\s\S]*8.30 pm[\s\S]*Low Tide Club/);
  assert.ok(html.includes(gig.access_notes));
  assert.ok(html.includes(`href="${gig.tickets}"`));
  assert.match(html, /default-src 'none'/);
  assert.match(html, /@media print/);
});

test('Only visible visitor fields are exported and ticket URLs must be HTTPS without credentials', () => {
  const unticketed = programmePage({...gig, ticketed:false, access_notes:null, other:'Private note'});
  assert.doesNotMatch(unticketed, /pier-tickets|Private note|>Access<|<a /);
  for (const tickets of [null, 'http://example.com', 'https://user@example.com', 'javascript:void(0)', '/link']) {
    const html = programmePage({...gig,tickets});
    assert.doesNotMatch(html, /<a /);
    assert.match(html, /Ticketed show/);
  }
});

test('Visitor text stays text and query parameters stay within the link', () => {
  const text = '</title><img src="x"> & <script>';
  const html = programmePage({
    ...gig, title:text, venue:text, access_notes:text, tickets:'https://example.org/?a=1&b="two"',
    sets:[{act:text,stage:text,starts:text}],
  });
  assert.doesNotMatch(html, /<img|<script/);
  assert.equal(html.split('&lt;img').length - 1,7);
  assert.match(html, /href="https:\/\/example.org\/\?a=1&amp;b=%22two%22"/);
});
