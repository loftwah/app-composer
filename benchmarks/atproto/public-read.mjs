import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const handle = 'loftwah.com';
const postCollection = 'app.bsky.feed.post';
const streamCollection = 'site.standard.document';
const streamEndpoint = 'wss://jetstream.us-west.bsky.network/xrpc/network.bsky.jetstream.subscribeEvents';
const maxEvents = 3;
const maxFrameBytes = 64 * 1024;

async function readPublic(url) {
  const response = await fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(5_000),
  });
  assert(response.ok, `${new URL(url).hostname} returned HTTP ${response.status}`);
  return response;
}

const readPublicJson = async url => (await readPublic(url)).json();

function recordAddress(uri, expectedCollection) {
  const address = uri?.match(/^at:\/\/(did:plc:[a-z2-7]{24})\/([a-z.]+)\/([a-z2-7]{13})$/);
  assert(address, 'Expected a public AT record address under a PLC identity with a TID key.');
  const [, did, collection, rkey] = address;
  assert.equal(collection, expectedCollection);
  return { uri, did, collection, rkey };
}

async function resolveBlueskyServer(did) {
  const didDocument = await readPublicJson(`https://plc.directory/${did}`);
  assert.equal(didDocument.id, did);
  const pds = didDocument.service?.find(service => service.id === '#atproto_pds' && service.type === 'AtprotoPersonalDataServer');
  assert(pds, 'The DID document does not name a personal data server.');
  const endpoint = new URL(pds.serviceEndpoint);
  assert.equal(endpoint.href, `${endpoint.origin}/`, 'The service endpoint must be an origin.');
  assert.match(endpoint.origin, /^https:\/\/[a-z0-9-]+\.(us-east|us-west)\.host\.bsky\.network$/);
  return { didDocument, endpoint };
}

async function readRecord(endpoint, { uri, did, collection, rkey }) {
  const recordUrl = new URL('/xrpc/com.atproto.repo.getRecord', endpoint);
  recordUrl.search = new URLSearchParams({ repo: did, collection, rkey });
  const record = await readPublicJson(recordUrl);
  assert.equal(record.uri, uri);
  assert.equal(record.value?.$type, collection);
  assert.match(record.cid, /^b[a-z2-7]+$/);
  return record;
}

async function readPinnedPublicPost() {
  const started = performance.now();
  const receipt = JSON.parse(await readFile(new URL('../../src/data/composer-priority-evaluation.json', import.meta.url), 'utf8'));
  const { atUri, cid } = receipt.experiment;
  const resolver = new URL('https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle');
  resolver.searchParams.set('handle', handle);
  const { did } = await readPublicJson(resolver);
  const address = recordAddress(atUri, postCollection);
  assert.equal(address.did, did, 'The public handle no longer resolves to the recorded post repository.');
  const { didDocument, endpoint } = await resolveBlueskyServer(did);
  assert(didDocument.alsoKnownAs?.includes(`at://${handle}`), 'The DID document does not confirm the handle.');
  const record = await readRecord(endpoint, address);
  assert.equal(record.cid, cid, 'The current public post differs from the recorded revision.');
  return { handle, did, pds: endpoint.origin, uri: atUri, cid, elapsedMs: Math.round(performance.now() - started) };
}

async function readStandardSiteReference() {
  const site = 'https://standard.site';
  const article = `${site}/docs/verification`;
  const publicationLink = `${site}/.well-known/site.standard.publication`;
  const [html, linkText] = await Promise.all(
    [article, publicationLink].map(async url => (await readPublic(url)).text()),
  );
  const documentLink = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map(([link]) => link)
    .find(link => /\srel=["']site\.standard\.document["']/i.test(link));
  const documentAddress = recordAddress(documentLink?.match(/\shref=["']([^"']+)["']/i)?.[1], streamCollection);
  const publicationAddress = recordAddress(linkText.trim(), 'site.standard.publication');
  assert.equal(documentAddress.did, publicationAddress.did);
  const { endpoint } = await resolveBlueskyServer(publicationAddress.did);
  const [document, publication] = await Promise.all([
    readRecord(endpoint, documentAddress),
    readRecord(endpoint, publicationAddress),
  ]);
  assert.equal(document.value.site, publication.uri);
  assert.equal(publication.value.url, site);
  assert.equal(new URL(document.value.path, publication.value.url).href, article);
  return {
    article, publicationLink, did: publicationAddress.did, pds: endpoint.origin,
    document: { uri: document.uri, cid: document.cid, path: document.value.path },
    publication: { uri: publication.uri, cid: publication.cid, url: publication.value.url },
  };
}

function sampleStream(windowMs, cursor) {
  const url = new URL(streamEndpoint);
  url.searchParams.set('collections', streamCollection);
  url.searchParams.set('kinds', 'commit');
  if (cursor !== null) url.searchParams.set('cursor', String(cursor));
  const started = performance.now();
  const socket = new WebSocket(url, 'xrpc.v1.json');
  return new Promise(resolve => {
    let opened = false;
    let frames = 0;
    let payloadBytes = 0;
    let firstSequence = null;
    let lastSequence = null;
    let finished = false;
    const timer = setTimeout(() => finish('time_limit'), windowMs);

    function finish(reason) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      socket.close(1000, 'End of bounded public sample');
      resolve({
        opened, frames, payloadBytes, firstSequence, lastSequence,
        resumedAt: cursor, reason, elapsedMs: Math.round(performance.now() - started),
      });
    }

    socket.addEventListener('open', () => { opened = true; }, { once: true });
    socket.addEventListener('error', () => finish('connection_error'), { once: true });
    socket.addEventListener('close', () => finish('remote_close'), { once: true });
    socket.addEventListener('message', ({ data }) => {
      if (finished) return;
      if (typeof data !== 'string' || Buffer.byteLength(data) > maxFrameBytes) {
        finish('frame_limit');
        return;
      }
      let event;
      try { event = JSON.parse(data)?.payload; }
      catch { finish('invalid_json'); return; }
      if (event?.$type !== 'network.bsky.jetstream.subscribeEvents#commit' ||
          event.collection !== streamCollection || !Number.isSafeInteger(event.seq) || event.seq < 1) {
        finish('unexpected_frame');
        return;
      }
      frames++;
      payloadBytes += Buffer.byteLength(data);
      firstSequence ??= event.seq;
      lastSequence = event.seq;
      if (frames >= maxEvents) finish('frame_count_limit');
    });
  });
}

const startedAt = new Date().toISOString();
const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--standard-site-reference') {
  const reference = await readStandardSiteReference();
  console.log(JSON.stringify({ startedAt, node: process.version, reference }, null, 2));
} else {
  assert.equal(args.length, 0, 'Pass no arguments for the record and stream check, or --standard-site-reference.');
  const post = await readPinnedPublicPost();
  const initial = await sampleStream(12_000, null);
  const reconnect = await sampleStream(8_000, initial.lastSequence);
  console.log(JSON.stringify({
    startedAt, node: process.version, post, stream: { endpoint: streamEndpoint, collection: streamCollection, initial, reconnect },
  }, null, 2));
  const normalStoppages = new Set(['time_limit', 'frame_count_limit']);
  if ([initial, reconnect].some(sample => !sample.opened || !normalStoppages.has(sample.reason)))
    process.exitCode = 1;
}
