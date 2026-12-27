import assert from 'node:assert/strict';
import test from 'node:test';
import {cardWebsite} from '../src/lib/persona-website.ts';

test('only print compact public HTTPS addresses and never display a partial hostname',()=>{
 for(const value of ['','https://a.local','https://127.0.0.1','https://user@example.com','http://example.com','https://example.com?token=secret','https://example.com/#private','https://'+'x'.repeat(40)+'.com'])assert.equal(cardWebsite(value),null);
 assert.equal(cardWebsite('https://example.com').label,'example.com');
 assert.equal(cardWebsite('https://example.com/me').label,'example.com/me');
 for(const path of ['a'.repeat(100),'安']) {
   const url=new URL('/'+path,'https://example.com');
   assert.deepEqual(cardWebsite(url.href),{label:url.host,href:url.href});
 }
});
