import { createHash } from 'node:crypto';
const hash = (data) => createHash('sha256').update(data).digest('hex');
const origin = new URL(process.argv[2]);
if (origin.hostname !== '127.0.0.1' || origin.protocol !== 'http:') throw Error('Loopback only');
const reads = [];
for (const tenant of ['a', 'b']) {
  for (const [kind, path] of [
    ['record', 'records/current'],
    ['attachment', 'attachments/current'],
    ['deleted', 'records/deleted'],
    ['deletedFile', 'attachments/deleted'],
    ['crossTenant', 'attachments/current'],
    ['anonymous', 'records/current'],
    ['revoked', 'attachments/current'],
  ]) {
    const actor =
      { crossTenant: tenant === 'a' ? 'b' : 'a', anonymous: '', revoked: 'revoked' }[kind] ?? tenant;
    const r = await fetch(new URL('/' + tenant + '/' + path, origin), {
      headers: { 'x-fixture-tenant': actor },
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    reads.push({ tenant, kind, status: r.status, sha256: hash(await r.text()) });
  }
}
console.log(JSON.stringify(reads));
