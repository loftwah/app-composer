// Opt-in discovery only. No credentials, remote targets, event methods or tool calls.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const port = Number(process.argv[2] ?? 4321);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const origin = 'http://127.0.0.1:' + port;
const clientInfo = { name: 'maestro-events-qualification', version: '1' };
const extension = 'io.modelcontextprotocol/events';
const version = '2026-07-28';
const capabilities = { extensions: { [extension]: {} } };

async function probe(path, modern) {
  const method = modern ? 'server/discover' : 'initialize';
  const params = modern ? {
    _meta: {
      'io.modelcontextprotocol/protocolVersion': version,
      'io.modelcontextprotocol/clientCapabilities': capabilities,
      'io.modelcontextprotocol/clientInfo': clientInfo,
    },
  } : { protocolVersion: '2025-11-25', capabilities: {}, clientInfo };
  const response = await fetch(origin + path, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20000),
    headers: {
      accept: 'application/json, text/event-stream', 'content-type': 'application/json',
      ...(modern ? { 'MCP-Protocol-Version': version, 'MCP-Method': method } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (path === '/_emdash/api/mcp') {
    assert([401, 403].includes(response.status), 'Check owner access policy before continuing');
    await response.body?.cancel();
    return { path, method, anonymous: response.status };
  }
  assert.equal(response.status, 200);
  const body = await response.text();
  const frame = response.headers.get('content-type')?.includes('text/event-stream')
    ? body.split('\n').find(line => line.startsWith('data:'))?.slice(5) : body;
  const reply = JSON.parse(frame);
  assert.equal(reply.id, 1);
  assert.equal(reply.jsonrpc, '2.0');
  const result = reply.result;
  assert.equal((result?.serverInfo ?? result?._meta?.['io.modelcontextprotocol/serverInfo'])?.name,
    'maestro-signal-room', 'Missing expected discovery response');
  const versions = result.supportedVersions ?? [result.protocolVersion];
  assert(versions.includes(modern ? version : params.protocolVersion));
  const caps = result.capabilities;
  assert(caps.tools);
  return { path, method, versions, tools: true,
    betaEvents: Object.hasOwn(caps.extensions ?? {}, extension), draftEvents: Object.hasOwn(caps, 'events') };
}

const results = [];
for (const path of ['/api/signal-room/mcp', '/_emdash/api/mcp']) {
  for (const modern of [false, true]) results.push(await probe(path, modern));
}
console.log(JSON.stringify(results, null, 2));
assert(!results.some(row => row.betaEvents || row.draftEvents), 'Requalify Signal Room capabilities');

// Anonymous access denial alone cannot establish authenticated capabilities.
const emdash = readFileSync(new URL('../../node_modules/emdash/src/mcp/server.ts', import.meta.url), 'utf8');
assert(emdash.includes('export function createMcpServer('));
assert(!/io\.modelcontextprotocol\/events|events\/(list|subscribe|unsubscribe)|\bevents\s*:/u.test(emdash),
  'Recheck EmDash server declarations');
console.log('Discovery stopped before events/list. Inspect authenticated server registrations before retesting.');
