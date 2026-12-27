import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const migration = name => readFileSync(new URL('../../migrations/' + name, import.meta.url), 'utf8');
export const stackSchema = ({ recovery = true } = {}) => ['0003_stacks.sql', '0004_stack_publications.sql', '0005_stack_publications_backfill.sql', '0006_stack_resources.sql', '0011_platform_requests.sql', '0007_resource_moderation.sql', '0009_private_outcomes.sql', ...(recovery ? ['0024_resource_operation_recovery.sql'] : [])].map(migration).join('\n');

export function sqliteD1({ schema = stackSchema(), interleave, afterBatch } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'composer-stacks-'));
  const path = join(dir, 'stacks.db');
  const cleanup = () => rmSync(dir, { recursive: true, force: true });
  function connect(work) {
    const connection = new DatabaseSync(path, { enableForeignKeyConstraints: true });
    try {
      return work(connection);
    } finally {
      connection.close();
    }
  }
  function execute(connection, { sql, params }) {
    const query = connection.prepare(sql);
    const values = params.map(value => typeof value === 'boolean' ? Number(value) : value ?? null);
    const count = connection.prepare('SELECT total_changes() AS total, changes() AS last');
    const before = count.get().total;
    const results = query.all(...values).map(row => ({ ...row }));
    const { total, last } = count.get();
    const changes = total === before ? 0 : last;
    return { success: true, meta: { changes }, results };
  }
  function migrate(script) {
    connect(connection => connection.exec(script));
  }
  try { migrate(schema); } catch (error) { cleanup(); throw error; }
  const db = {
    path,
    cleanup,
    observations: [],
    observe: null,
    migrate,
    prepare(sql) {
      const prepared = params => ({
        sql,
        params,
        bind(...values) { return prepared(values); },
        async all() {
          if (interleave) await interleave(sql, params);
          return connect(connection => execute(connection, { sql, params }));
        },
        async first() { return (await this.all()).results[0] ?? null; },
        async run() { return this.all(); },
      });
      return prepared([]);
    },
    async batch(statements) {
      // A competing request can land before the transaction begins, never in
      // the middle of its writes. Independent readers below inspect every gap.
      if (interleave) for (const { sql, params } of statements) await interleave(sql, params);
      const observations = [];
      const results = connect(connection => {
        connection.exec('BEGIN IMMEDIATE');
        const rows = statements.map(statement => {
          const result = execute(connection, statement);
          if (db.observe) observations.push(connect(reader => execute(reader, db.observe).results));
          return result;
        });
        connection.exec('COMMIT');
        return rows;
      });
      db.observations.push(...observations);
      if (afterBatch) await afterBatch(statements);
      return results;
    },
  };
  return db;
}
