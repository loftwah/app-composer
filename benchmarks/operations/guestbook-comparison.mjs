// Invoked only by the isolated two-team demo, against the same local Guestbook.
import assert from 'node:assert/strict';
import { resourceConnection } from '../../src/lib/resource-client.ts';

export async function compareGuestbook({ runtime, teams, forward, origin, governedMs, pin, simulateLostReply, count }) {
  const approvals = new Set();
  const start = performance.now();
  const before = count();
  const books = teams.map(team => ({
    client: resourceConnection(runtime, team.id),
    workspace: team.id,
    id: crypto.randomUUID(),
    version: 0,
  }));
  async function apply(book, action, args = {}) {
    const operationId = crypto.randomUUID();
    const command = { action, operationId, ...args };
    const response = await book.client.command(book.id, command, async () => {
      if (!approvals.has(book.workspace)) throw Error('Withdrawn lab approval');
    });
    if (!approvals.has(book.workspace)) {
      assert.equal(response.outcome, 'refused');
      return;
    }
    if (response.outcome === 'unknown') {
      assert.equal(action, 'activate');
      const stored = await book.client.reconcile(book.id, operationId, command, pin);
      assert.ok(stored);
      book.reconciled = true;
      book.version = stored.resource.version;
      return stored;
    }
    assert.equal(response.outcome, 'applied');
    book.version = response.reply.resource.version;
    return response.reply;
  }
  async function publish(book, title) {
    const configuration = {
      title, intro: 'Fictional team demonstration. No sensitive records.',
      theme: 'midnight', layout: 'grid', guestAccess: 'closed',
    };
    const staged = await apply(book, 'stage', { expectedVersion: book.version, configuration });
    const active = await apply(book, 'activate', {
      expectedVersion: book.version, configurationRevision: staged.configuration.revision,
      configurationDigest: staged.configuration.digest,
    });
    const path = '/guestbook/r/' + book.id + '/c/' + active.configuration.revision + '/';
    const page = await forward(new Request(origin + path));
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes('<h1 id="collection-title">' + title + '</h1>'));
    assert.ok(html.includes('rel="canonical" href="' + origin + path + '"'));
  }
  for (const [i, book] of books.entries()) {
    approvals.add(book.workspace);
    await apply(book, 'create');
    await publish(book, i ? 'Fictional Beacon' : 'Fictional Atlas');
  }
  const directMs = performance.now() - start;
  const [a, b] = books;
  const stable = await b.client.status(b.id);
  await assert.rejects(b.client.status(a.id), /could not be read/);
  await publish(a, 'Atlas revised');
  simulateLostReply();
  await publish(a, 'Atlas recovered');
  assert.equal(a.reconciled, true);
  assert.deepEqual(await b.client.status(b.id), stable);
  assert.equal(count() - before, 10);
  approvals.delete(a.workspace);
  await apply(a, 'control', { expectedVersion: a.version, paused: true, visible: false });
  assert.equal(count() - before, 10);
  return {
    teams: books.length, directCreateMs: Math.round(directMs), governedCreateMs: Math.round(governedMs),
    directOperations: count() - before, peerReadDenied: true, peerUnchanged: true,
    lostReplyReconciled: a.reconciled, localControlAfterWithdrawal: 'refused',
  };
}
