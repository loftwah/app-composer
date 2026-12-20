// Serve the public guide and its real clipboard handler in isolation.
// Only the guide is executable. Keep analytics, account state and writes out.
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const source = readFileSync(process.argv[2], 'utf8');
const styles = [...source.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map(m => m[0]).join('');
const sheet = source.match(/href="(\/_astro\/Base\.[\w-]+\.css)"/)[1];
const css = readFileSync('.cloudflare/output/v1/workers/default/assets' + sheet);
const article = source.match(/<article class="free-first"[\s\S]*?<\/article>/)[0];
const script = source.slice(source.lastIndexOf('<script type="module">'));
assert(script.includes('navigator.clipboard.writeText') && script.includes('if(e!==r)return'));
const clean = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Get Ready</title>' +
  '<link rel="stylesheet" href="/base.css">' + styles + '</head><body><main>' + article + '</main>' + script + '</body></html>';
const broken = clean.replace(' Copy Markdown</button>', '</button>')
  .replace('</head>', '<style>.free-first-actions{min-width:640px}</style></head>')
  .replace('if(e!==r)return;', '');
assert(!broken.includes(' Copy Markdown</button>'));
for (const data of [css,clean,broken]) console.log(createHash('sha256').update(data).digest('hex'));
createServer((req,res) => {
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'unsafe-inline'");
  if (req.method !== 'GET') return res.writeHead(405).end();
  if (req.url === '/base.css') return res.writeHead(200,{'Content-Type':'text/css'}).end(css);
  if (!['/control','/preview'].includes(req.url)) return res.writeHead(404).end();
  const fault = req.url === '/preview' && readFileSync(process.argv[3],'utf8').trim() === 'fault';
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(fault ? broken : clean);
}).listen(4589,'127.0.0.1');
