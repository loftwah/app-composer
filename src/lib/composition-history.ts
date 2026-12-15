import type { MountedApp } from './composition.ts';

export type CompositionRecord = { id: string; state: string; created_at: string; manifest_json: string };
export type SourceCheck = { id: string; repository: string; commit_sha: string; reviewed: string };
const states = ['active', 'staged', 'rejected', 'superseded'];
const sha = /^[0-9a-f]{40}$/;

// Only project public apps already named in the lock. Neither URLs nor
// settings from historical manifests should become page content.
export async function compositionHistory(
  apps: MountedApp[], current: string, checks: SourceCheck[], releases: CompositionRecord[],
) {
  const entries = await Promise.all(releases.map(async row => {
    if (!states.includes(row.state) || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(row.created_at)) return null;
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(row.manifest_json));
    if (Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('') !== row.id) return null;
    try {
      const { apps: sources } = JSON.parse(row.manifest_json);
      if (!Array.isArray(sources)) return null;
      const revisions = apps.flatMap(app => {
        const found = sources.filter(source => source?.id === app.id);
        const source = found[0];
        if (found.length !== 1 || source.repository !== app.repository ||
          typeof source.commit !== 'string' || !sha.test(source.commit)) return [];
        return [{ app, commit: source.commit }];
      });
      if (!revisions.length) return null;
      return { id: row.id, state: row.state, created: row.created_at, revisions };
    } catch {
      return null;
    }
  }));
  const active = entries.filter(entry => entry?.state === 'active');
  const verified = active.length === 1 && releases.filter(r => r.state === 'active').length === 1
    && active[0]?.id === current && active[0].revisions.length === apps.length
    && active[0].revisions.every(({ app, commit }) => app.commit === commit);
  const checked = apps.flatMap(app => {
    const row = checks.find(c => c.id === app.id && c.repository === app.repository);
    if (!row || !sha.test(row.commit_sha) || !/^\d{4}-\d\d-\d\d$/.test(row.reviewed)) return [];
    return [{ app, commit: row.commit_sha, reviewed: row.reviewed }];
  });
  return { verified, checked, entries: entries.filter(entry => entry !== null), omitted: entries.includes(null) };
}
