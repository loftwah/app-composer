#!/usr/bin/env node
/**
 * Read-only FinOps evidence collector and attribution view.
 *
 *   node scripts/finops-attribution.mjs --plan    # GET plan + missing authority (offline)
 *   node scripts/finops-attribution.mjs --allow-live-read > observation.json
 *   node scripts/finops-attribution.mjs --allow-live-read --view
 *
 * Only GET requests are made, to the fixed Cloudflare API v4 paths below. This
 * never writes, never changes a plan and never prints the token. The mapping is
 * read from wrangler.jsonc, so a resource is attributed only when this
 * repository records it. Independent apps have no recorded provider mapping
 * here and stay unallocated; that is honest, not an omission to guess around.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildAttribution, attributionContract, missingAuthority } from '../src/lib/cost-attribution.ts';
import { apps } from '../src/lib/apps.ts';

import {
  DEFAULT_DEADLINE_MS, DEFAULT_MAX_PAGES, DEFAULT_MAX_REQUESTS, DEFAULT_PER_PAGE,
  DEFAULT_TIMEOUT_MS, providerListPath, readProviderJson,
} from '../src/lib/provider-inventory.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const API = 'https://api.cloudflare.com/client/v4';
export const readPaths = (account) => [
  `/accounts/${account}/`,
  `/accounts/${account}/workers/scripts`,
  `/accounts/${account}/d1/database`,
  `/accounts/${account}/r2/buckets`,
];

/** Mapping recorded by this repository: wrangler.jsonc only. */
export function recordedMapping(configuration) {
  const mapping = [];
  const add = (environmentId, kind, resourceName, extra = {}) =>
    mapping.push({ accountId: configuration.account_id, appId: 'app-composer', environmentId, kind, resourceName, recordedIn: 'wrangler.jsonc', ...extra });
  add('production', 'worker', configuration.name);
  for (const database of configuration.d1_databases ?? []) add('production', 'd1', database.database_name, { resourceId: database.database_id });
  for (const bucket of configuration.r2_buckets ?? []) add('production', 'r2', bucket.bucket_name);
  const preview = configuration.env?.preview;
  if (preview?.name) add('preview', 'worker', preview.name);
  for (const database of preview?.d1_databases ?? []) add('preview', 'd1', database.database_name, { resourceId: database.database_id });
  for (const bucket of preview?.r2_buckets ?? []) add('preview', 'r2', bucket.bucket_name);
  return mapping;
}

/** Independent apps whose provider resources are not recorded in this repo. */
export function unmappedApps() {
  return apps.map((app) => app.id);
}

// The same request limits cover inventory, cursor pages and every usage read.
function reader(token, request) {
  const deadline = Date.now() + DEFAULT_DEADLINE_MS;
  let remaining = DEFAULT_MAX_REQUESTS;
  return async path => {
    const timeout = Math.min(DEFAULT_TIMEOUT_MS, deadline - Date.now());
    if (remaining === 0 || timeout <= 0) throw Object.assign(Error('Provider read budget exhausted.'), { budget: true });
    remaining--;
    const reply = await readProviderJson(request, API + path, token, timeout).catch(error => {
      // A provider message can echo private request data. Keep only its status.
      const status = Number.isInteger(error?.status) ? error.status : undefined;
      throw Object.assign(Error(status ? 'Provider read failed with HTTP ' + status : 'Provider read failed.'), { status });
    });
    if (reply.status !== 200 || !reply.confirmed) throw Error('Provider read was not confirmed.');
    return reply;
  };
}

async function inventory(read, account, path, kind, key, max) {
  const items = [], seen = new Set();
  let next = path, total, pages;
  for (let page = 1; page <= DEFAULT_MAX_PAGES; page++) {
    const {result, resultInfo: info} = await read(next);
    const rows = kind === 'r2' ? result?.buckets : result;
    if ((info != null && (typeof info !== 'object' || Array.isArray(info))) ||
        !Array.isArray(rows) || rows.length + items.length > max ||
        (info?.page !== undefined && info.page !== page) ||
        (info?.count !== undefined && info.count !== rows.length))
      throw Error('Invalid provider inventory page.');
    for (const item of rows) {
      const id = item?.[key];
      if (typeof id !== 'string' || !id.trim() || seen.has(id)) throw Error('Invalid or repeated inventory identity.');
      seen.add(id);
      items.push(item);
    }
    if (info?.total_count !== undefined) {
      total ??= info.total_count;
      if (!Number.isSafeInteger(total) || total !== info.total_count || items.length > total)
        throw Error('Inconsistent provider inventory count.');
    }
    if (info?.total_pages !== undefined) {
      pages ??= info.total_pages;
      if (!Number.isSafeInteger(pages) || pages !== info.total_pages || pages < page)
        throw Error('Inconsistent provider page count.');
    }
    if (kind === 'r2' && info?.cursor != null && info.cursor !== '') {
      if (typeof info.cursor !== 'string' || info.cursor.length > 4096) throw Error('Invalid bucket cursor.');
      next = path + '?cursor=' + encodeURIComponent(info.cursor);
    } else if (kind !== 'r2' && (page < pages || items.length < total)) {
      next = providerListPath(account, kind === 'd1' ? '/d1/database' : '/workers/scripts', page + 1, info?.per_page ?? DEFAULT_PER_PAGE);
    } else {
      if ((total !== undefined && total !== items.length) || page < pages)
        throw Error('Incomplete provider inventory.');
      return items;
    }
    if (!rows.length) break;
  }
  throw Error('Provider inventory is incomplete at the page limit.');
}

// R2 encodes integer counts as decimal strings. Never coerce missing values.
function count(raw) {
  const n = typeof raw === 'string' && /^(0|[1-9][0-9]*)$/.test(raw) ? Number(raw) : raw;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export async function collect({ token, account, now = new Date(), request = fetch }) {
  if (!/^[a-f0-9]{32}$/.test(account ?? '')) throw new Error('Select the exact 32-character Cloudflare account id.');
  if (!token) throw new Error('No Cloudflare token is available for the read.');
  const read = reader(token, request);
  const [identity, workerPath, databasePath, bucketPath] = readPaths(account);
  if ((await read(identity)).result?.id !== account) throw Error('The provider account does not match.');
  const workers = await inventory(read, account, workerPath, 'worker', 'id', 1000);
  const databases = await inventory(read, account, databasePath, 'd1', 'uuid', 500);
  const buckets = await inventory(read, account, bucketPath, 'r2', 'name', 500);
  const r2 = [];
  for (const {name} of buckets) {
    if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(name)) throw Error('Invalid bucket name.');
    let usage, unavailable;
    try {
      usage = (await read(bucketPath + '/' + name + '/usage')).result;
    } catch (error) {
      unavailable = error.budget ? 'budget' : error.status ?? 'unread';
    }
    const periodEnd = typeof usage?.end === 'string' && Number.isFinite(Date.parse(usage.end)) ? usage.end : null;
    r2.push({name, payloadBytes: periodEnd ? count(usage.payloadSize) : null,
      objectCount: periodEnd ? count(usage.objectCount) : null, periodEnd, unavailable});
  }
  return {
    source: 'cloudflare-rest-read',
    accountId: account,
    capturedAt: now.toISOString(),
    windowEnd: r2.length && r2.every(row => row.periodEnd === r2[0].periodEnd) ? r2[0].periodEnd : null,
    workers: workers.map(({id}) => ({id})),
    d1: databases.map(({uuid,name,file_size}) => ({uuid, name, fileSize: count(file_size)})),
    r2,
  };
}

function plan(account) {
  return {
    contract: attributionContract,
    mode: 'plan',
    account,
    requests: readPaths(account).map((path) => ({ method: 'GET', path })),
    limits: {requests: DEFAULT_MAX_REQUESTS, pagesPerList: DEFAULT_MAX_PAGES, elapsedMs: DEFAULT_DEADLINE_MS},
    additionalReads: ['Continuation pages for listed resources within the read limits', '/accounts/{account}/r2/buckets/{bucket}/usage for each listed bucket'],
    missingAuthority: missingAuthority(),
    note: 'No billing, plan, subscription or analytics write is attempted. This REST collector does not query GraphQL analytics.',
  };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const account = process.env.CLOUDFLARE_ACCOUNT_ID ?? '';
  if (args.has('--plan')) {
    process.stdout.write(JSON.stringify(plan(account || '{account}'), null, 2) + '\n');
    return 0;
  }
  if (!args.has('--allow-live-read')) {
    process.stderr.write('Refused: pass --allow-live-read for the fixed GET reads, or --plan to inspect them offline.\n');
    return 2;
  }
  const configuration = JSON.parse(readFileSync(resolve(root, 'wrangler.jsonc'), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
  if (configuration.account_id !== account) throw Error('Select the account declared in wrangler.jsonc.');
  const observation = await collect({ token: process.env.CLOUDFLARE_API_TOKEN_READ ?? process.env.CLOUDFLARE_API_TOKEN, account });
  if (args.has('--view')) {
    const view = buildAttribution({ mapping: recordedMapping(configuration), observation });
    process.stdout.write(JSON.stringify({ ...view, unmappedApps: unmappedApps() }, null, 2) + '\n');
    return 0;
  }
  process.stdout.write(JSON.stringify(observation, null, 2) + '\n');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.exitCode = await main();
  } catch (error) {
    process.stderr.write(`FinOps read failed: ${error instanceof Error ? error.message : 'unknown'}. No write was attempted.\n`);
    process.exitCode = 1;
  }
}
