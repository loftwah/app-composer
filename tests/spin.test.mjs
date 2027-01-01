import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { advanceSpin, createSpin, purgeExpiredSpins, readSpin } from '../src/lib/spin-session.ts';
import { spinProgress, unbiasedIndex, validateSpinConfig, verifySpin } from '../src/lib/spin-protocol.mjs';

const now = Date.parse('2026-11-27T08:00:00Z');
const config = { question: 'What should we play?', entries: ['Chess', 'Codenames'], bestOf: 3 };

function database(test) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0045_spin_sessions.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../migrations/0046_spin_open_rounds.sql', import.meta.url), 'utf8'));
  test.after(() => db.close());
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...values) {
          return {
            first: async () => stmt.get(...values) ?? null,
            all: async () => ({ results: stmt.all(...values) }),
            run: async () => ({ meta: { changes: Number(stmt.run(...values).changes) } }),
          };
        },
      };
    },
  };
}

test('series rules, duplicate labels and rejection sampling', () => {
  assert.equal(validateSpinConfig({ ...config, entries: ['Chess', 'chess'] }), null);
  assert.equal(validateSpinConfig({ ...config, bestOf: 4 }), null);
  assert.equal(spinProgress(config, [{ winner: 1 }, { winner: 1 }]).winner, 1);
  const three = { ...config, entries: ['Chess', 'Codenames', 'Jackbox'] };
  const rounds = [{ winner: 1 }, { winner: 0 }, { winner: 2 }];
  assert.deepEqual(spinProgress(three, rounds), { totals: [1, 1, 1], eligible: [0, 1, 2], winner: -1, tieBreak: true });
  assert.equal(spinProgress(three, [...rounds, { winner: 2 }]).winner, 2);
  assert.equal(unbiasedIndex(0xffffffff, 3), -1);
  assert.equal(unbiasedIndex(0xfffffffe, 3), 2);
});

test('a session reveals no seed before completion and concurrent requests append one draw', async ctx => {
  const db = database(ctx);
  const { owner, session } = await createSpin(db, config, now);
  assert.equal('seed' in session, false);
  assert.equal('owner' in await readSpin(db, session.id, now), false);
  assert.equal((await advanceSpin(db, session.id, 'bad', 0, 'spin', now)).status, 403);
  const attempts = await Promise.all(Array.from({ length: 12 }, () =>
    advanceSpin(db, session.id, owner, 0, 'spin', now)));
  assert.ok(attempts.every(result => result.session.rounds.length === 1));
  assert.ok(attempts.every(result => result.session.rounds[0].winner === attempts[0].session.rounds[0].winner));
  let next = await readSpin(db, session.id, now);
  assert.equal(next.configHash, session.configHash);
  while (next.status === 'open') next = (await advanceSpin(db, session.id, owner, next.revision, 'spin', now)).session;
  assert.equal(next.status, 'completed');
  assert.equal(await verifySpin(next), true);
  assert.equal(await verifySpin({ ...next, config: { ...next.config, entries: ['Chess', 'Tacos'] } }), false);
  assert.equal(await verifySpin({ ...next, rounds: [{ ...next.rounds[0], winner: 1 - next.rounds[0].winner }, ...next.rounds.slice(1)] }), false);
  assert.deepEqual((await advanceSpin(db, session.id, owner, next.revision, 'spin', now)).session, next);
});

test('abandonment closes the wheel, reveals its seed and never extends retention', async ctx => {
  const db = database(ctx);
  const { owner, session } = await createSpin(db, config, now);
  const next = (await advanceSpin(db, session.id, owner, 0, 'abandon', now)).session;
  assert.equal(next.status, 'abandoned');
  assert.equal(await verifySpin(next), true);
  assert.deepEqual((await advanceSpin(db, session.id, owner, 1, 'spin', now)).session, next);
  assert.equal(await readSpin(db, session.id, Date.parse(next.expiresAt)), null);
  await purgeExpiredSpins(db, Date.parse(next.expiresAt));
  assert.equal(await readSpin(db, session.id, now), null);
});

test('the Australian takeaway wheel fits and new large wheels stay independently verifiable', async ctx => {
  const { spinPresetById, spinPresetGroups } = await import('../src/lib/spin-presets.mjs');
  const { spinChoiceLimit, validateSpinConfig } = await import('../src/lib/spin-protocol.mjs');
  const presets = spinPresetGroups.flatMap(group => group.presets);
  assert.ok(presets.length >= 25);
  for (const preset of presets.filter(item => item.id !== 'custom')) {
    assert.ok(validateSpinConfig({ question: preset.question, entries: preset.entries, bestOf: 3 }), preset.id);
  }
  assert.equal(spinPresetById.takeaway.entries.length, 24);
  assert.deepEqual(spinPresetById['fast-food-three'].entries, ['Maccas', 'Hungry Jack’s', 'KFC']);
  const entries = Array.from({length: spinChoiceLimit}, (_, index) => 'Choice ' + (index + 1));
  assert.ok(validateSpinConfig({ question: 'Which choice?', entries, bestOf: 3 }));
  assert.equal(validateSpinConfig({ question: 'Which choice?', entries: [...entries, 'Overflow'], bestOf: 3 }), null);
  const db = database(ctx);
  const created = await createSpin(db, { question: 'Which choice?', entries, bestOf: 1 }, now);
  const outcome = await advanceSpin(db, created.session.id, created.owner, 0, 'spin', now);
  assert.equal(outcome.session.status, 'completed');
  assert.equal(await verifySpin(outcome.session), true);
});

test('an open session keeps its tally beyond fixed series and can be finished once', async ctx => {
  const db = database(ctx);
  const { owner, session } = await createSpin(db, { ...config, bestOf: 0 }, now);
  assert.equal((await advanceSpin(db, session.id, owner, 0, 'finish', now)).status, 409);
  assert.equal((await advanceSpin(db, session.id, 'bad', 0, 'spin', now)).status, 403);
  const initial = await Promise.all(Array.from({ length: 8 }, () => advanceSpin(db, session.id, owner, 0, 'spin', now)));
  assert.ok(initial.every(result => result.session.rounds.length === 1));
  let next = initial[0].session;
  for (let index = 1; index < 33; index++) {
    next = (await advanceSpin(db, session.id, owner, next.revision, 'spin', now + index)).session;
  }
  assert.equal(next.status, 'open');
  assert.equal(next.winner, -1);
  assert.equal(next.rounds.length, 33);
  assert.equal(next.totals.reduce((total, count) => total + count, 0), 33);
  assert.ok(next.rounds.every((round, index) => round.index === index && !round.tieBreak && round.eligible.length === 2));
  assert.equal('seed' in next, false);
  assert.equal((await advanceSpin(db, session.id, owner, 32, 'finish', now)).session.status, 'open');
  const [first, duplicate] = await Promise.all([
    advanceSpin(db, session.id, owner, next.revision, 'finish', now),
    advanceSpin(db, session.id, owner, next.revision, 'finish', now),
  ]);
  assert.deepEqual(first, duplicate);
  assert.equal(first.session.status, 'completed');
  assert.ok(first.session.winner >= 0);
  assert.equal(first.session.expiresAt, session.expiresAt);
  assert.equal(await verifySpin(first.session), true);
  assert.equal(await verifySpin({ ...first.session, rounds: first.session.rounds.slice(1) }), false);
  assert.deepEqual((await advanceSpin(db, session.id, owner, first.session.revision, 'spin', now)).session, first.session);
  await purgeExpiredSpins(db, Date.parse(session.expiresAt));
  const { results } = await db.prepare('SELECT * FROM composer_spin_open_rounds WHERE session_id=?').bind(session.id).all();
  assert.deepEqual(results, []);
});

test('an open session ends with a tie when the top scores match', async () => {
  const { configHash, seedCommitment, spinOpenRound, spinVersion } = await import('../src/lib/spin-protocol.mjs');
  const id = '12345678-1234-1234-1234-123456789abc';
  const open = { ...config, bestOf: 0 };
  const hash = await configHash(id, open);
  const seed = 'a'.repeat(64);
  const rounds = [];
  do {
    rounds.push(await spinOpenRound(seed, hash, open.entries, rounds.length));
    assert.ok(rounds.length <= 64);
  } while (spinProgress(open, rounds).totals[0] !== spinProgress(open, rounds).totals[1]);
  const result = spinProgress(open, rounds, true);
  assert.equal(result.winner, -1);
  const receipt = { version: spinVersion, id, config: open, configHash: hash,
    commitment: await seedCommitment(hash, seed), seed, status: 'completed', rounds, totals: result.totals, winner: -1 };
  assert.equal(await verifySpin(receipt), true);
  assert.equal(await verifySpin({ ...receipt, winner: 0 }), false);
});

test('all public Spin examples are completed receipts with no creator key', async () => {
  const { readSpinExample, spinExamples } = await import('../src/lib/spin-examples.ts');
  for (const key of Object.keys(spinExamples)) {
    const receipt = await readSpinExample(key);
    assert.equal(receipt.status, 'completed');
    assert.equal('owner' in receipt, false);
    assert.equal(await verifySpin(receipt), true);
  }
  assert.equal(await readSpinExample('constructor'), null);
});

test('downloaded records can be checked after expiry, with or without a witnessed code', async () => {
  const { inspectRecord, spinDiagnostics } = await import('../src/lib/spin-record.mjs');
  const { readSpinExample, spinExamples } = await import('../src/lib/spin-examples.ts');
  const file = value => new Blob([JSON.stringify(value)]);
  for (const key of Object.keys(spinExamples)) {
    const record = await readSpinExample(key);
    const code = record.commitment;
    assert.equal((await inspectRecord(file(record))).state, 'consistent');
    assert.equal((await inspectRecord(file(record), code.toUpperCase())).state, 'matched');
    assert.equal((await inspectRecord(file(record), '0'.repeat(64))).state, 'different');
    for (const patch of [{ revision: 0 }, { tieBreak: true }, { winner: -1 }, { seed: [record.seed] },
      { totals: [] }, { config: { ...record.config, question: 'Replacement' } }]) {
      assert.deepEqual(await inspectRecord(file({ ...record, ...patch })), { state: 'invalid' });
    }
    const report = spinDiagnostics('build', record, 'spinning', true, 'matched');
    assert.equal(report.example, true);
    assert.deepEqual(report.totals, record.totals);
    for (const secret of [record.id, record.seed, code, record.config.question, ...record.config.entries])
      assert.ok(!JSON.stringify(report).includes(JSON.stringify(secret)));
  }
  assert.equal((await inspectRecord(new Blob(['bad']))).state, 'file');
  assert.equal((await inspectRecord(new Blob(), 'abc')).state, 'code');
  assert.equal((await inspectRecord({ size: 9 * 1024 * 1024 })).state, 'size');
});

test('the record checker distinguishes a running tally, a stopped tally and a completed tally', async ctx => {
  const { inspectRecord } = await import('../src/lib/spin-record.mjs');
  const db = database(ctx);
  for (const action of ['finish', 'abandon']) {
    const { owner, session } = await createSpin(db, { ...config, bestOf: 0 }, now);
    const read = value => inspectRecord(new Blob([JSON.stringify(value)]), session.commitment);
    assert.equal((await read(session)).state, 'open');
    await advanceSpin(db, session.id, owner, 0, 'spin', now);
    const result = await advanceSpin(db, session.id, owner, 1, action, now);
    const checked = await read(result.session);
    assert.equal(checked.state, 'matched');
    assert.equal(checked.record.status, action === 'finish' ? 'completed' : 'abandoned');
  }
});

test('compact open tallies restore identical records before verification and download', async ctx => {
  const { encodeSpinHistory, decodeSpinHistory, historyFormat } = await import('../src/lib/spin-history.mjs');
  const db = database(ctx);
  const { owner, session } = await createSpin(db, { ...config, bestOf: 0 }, now);
  let next = session;
  for (let index = 0; index < 64; index++) {
    assert.equal(encodeSpinHistory(next, historyFormat), next);
    next = (await advanceSpin(db, session.id, owner, next.revision, 'spin', now + index)).session;
  }
  assert.equal(encodeSpinHistory(next, null), next);
  assert.equal(encodeSpinHistory(next, 'unknown'), next);
  assert.equal(decodeSpinHistory(next), next);
  const fixed = { ...next, config };
  assert.equal(encodeSpinHistory(fixed, historyFormat), fixed);
  const encoded = encodeSpinHistory(next, historyFormat);
  assert.equal(encoded.rounds.rows.length, 64);
  assert.equal('seed' in encoded, false);
  assert.throws(() => decodeSpinHistory({ ...encoded, config }));
  assert.throws(() => decodeSpinHistory({ ...encoded, rounds: { ...encoded.rounds, rows: null } }));
  assert.deepEqual(decodeSpinHistory(JSON.parse(JSON.stringify(encoded))), next);

  const { session: final } = await advanceSpin(db, session.id, owner, 64, 'finish', now + 65);
  const wire = JSON.stringify(encodeSpinHistory(final, historyFormat));
  for (const damage of [
    history => history.rows.pop(),
    history => history.rows[0].pop(),
    history => history.rows[0][1] = -1,
    history => history.eligible.pop(),
    history => history.format = 'unknown',
  ]) {
    const damaged = JSON.parse(wire);
    damage(damaged.rounds);
    assert.throws(() => decodeSpinHistory(damaged), /Invalid spin history/);
  }
  const restored = decodeSpinHistory(JSON.parse(wire));
  assert.equal(JSON.stringify(restored, null, 2), JSON.stringify(final, null, 2));
  assert.equal(await verifySpin(restored), true);
  const changed = JSON.parse(wire);
  changed.rounds.rows[1][0] = 42;
  assert.equal(await verifySpin(decodeSpinHistory(changed)), false);
  const altered = JSON.parse(wire);
  altered.rounds.eligible.reverse();
  assert.equal(await verifySpin(decodeSpinHistory(altered)), false);
});

test('open tally verification checks both sides of a batch and its final partial round', async ctx => {
  const db = database(ctx);
  const { owner, session } = await createSpin(db, { ...config, bestOf: 0 }, now);
  for (let i = 0; i < 65; i++)
    await advanceSpin(db, session.id, owner, i, 'spin', now + i);
  const { session: receipt } = await advanceSpin(db, session.id, owner, 65, 'finish', now + 66);
  assert.equal(await verifySpin(receipt), true);
  for (const index of [0, 31, 32, 63, 64]) {
    const rounds = receipt.rounds.slice();
    rounds[index] = { ...rounds[index], index: index + 1 };
    assert.equal(await verifySpin({ ...receipt, rounds }), false);
  }
  const controller = new AbortController();
  const checking = verifySpin(receipt, controller.signal);
  controller.abort();
  await assert.rejects(checking, { name: 'AbortError' });
});

test('a Spin example link selects exactly one named public replay', async () => {
  const { readSpinExample, spinExampleFrom } = await import('../src/lib/spin-examples.ts');
  assert.equal(await readSpinExample(['coin']), null);
  const select = query => spinExampleFrom(new URLSearchParams(query));
  assert.equal(select('example=coin'), 'coin');
  for (const query of ['example=coin&example=game-night', 'example=coin&example=coin',
    'example=coin&session=other', 'example=coin&session=', 'example=constructor', 'example=', '']) {
    assert.equal(select(query), '');
  }
});
