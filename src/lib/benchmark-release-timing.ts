import { z } from 'zod';

// Narrow projection of lib/delivery/release-timing.mjs. Never carry paths,
// exception text, alerts, stage names or arbitrary notes into run history.
const milliseconds = z.number().int().nonnegative();
const revision = z.string().regex(/^[a-f0-9]{40}$/);
const receipt = z.object({
  schema: z.literal('release-timing/v1'),
  version: z.literal(1),
  project: z.literal('app-composer'),
  repo: z.literal('loftwah/app-composer'),
  kind: z.literal('worker-production'),
  runId: z.string().min(8).max(128),
  status: z.enum(['failed', 'incomplete', 'passed', 'over-budget']),
  startedAt: z.iso.datetime(),
  endedAt: z.iso.datetime(),
  sha: revision,
  liveRevision: revision.optional(),
  totalMs: milliseconds,
  limitMs: milliseconds.positive(),
  stages: z.array(z.object({ durationMs: milliseconds })).max(200),
  notes: z.object({
    liveRevision: revision.optional(),
    firstEditAt: z.iso.datetime().optional(),
    firstEditToGuardStartMs: milliseconds.optional(),
    firstEditToLiveIdentityMs: milliseconds.optional(),
  }),
});

export function releaseTimingReport(input: unknown) {
  const r = receipt.parse(input);
  const n = r.notes;
  const start = Date.parse(r.startedAt);
  const completed = r.status === 'passed' || r.status === 'over-budget';
  const inconsistent = () => Error('Inconsistent release measurements');
  if (
    // Wall and monotonic clocks are sampled separately during finalisation.
    Date.parse(r.endedAt) < start ||
    Math.abs(Date.parse(r.endedAt) - start - r.totalMs) > 20 ||
    r.stages.reduce((total, s) => total + s.durationMs, 0) >
      r.totalMs + Math.max(5, r.stages.length * 2) ||
    (completed &&
      (n.liveRevision !== r.sha ||
        (r.liveRevision && r.liveRevision !== r.sha) ||
        (r.status === 'passed') !== (r.totalMs < r.limitMs)))
  )
    throw inconsistent();
  const whole = n.firstEditToLiveIdentityMs;
  const lead = n.firstEditToGuardStartMs;
  if (
    whole !== undefined ||
    lead !== undefined ||
    n.firstEditAt !== undefined
  ) {
    if (
      !completed ||
      !n.firstEditAt ||
      lead === undefined ||
      whole === undefined ||
      lead !== start - Date.parse(n.firstEditAt) ||
      Math.abs(lead + r.totalMs - whole) > 1
    )
      throw inconsistent();
  }
  const under = (ms: number) => (ms < r.limitMs ? 'pass' : 'fail');
  return {
    source: r.sha,
    generatedAt: r.endedAt,
    pack: { id: 'release-timing/v1' },
    suites: [
      {
        id: 'app-composer/worker-production',
        name: 'App Composer · Worker release',
        checks: [
          {
            id: 'guard',
            name: 'Release guard · under ' + r.limitMs + ' ms',
            status: completed
              ? under(r.totalMs)
              : r.status === 'failed'
                ? 'fail'
                : 'blocked',
            detail: completed
              ? 'Reported live revision matches the source. Guard took ' +
                r.totalMs +
                ' ms.'
              : 'Attempt ' +
                r.status +
                ' after ' +
                r.totalMs +
                ' ms. No completed release time.',
          },
          {
            id: 'lead',
            name: 'Recorded time before the guard',
            status: lead === undefined ? 'blocked' : 'pass',
            detail:
              lead === undefined
                ? 'No start interval in this receipt.'
                : lead + ' ms between first edit and guard start.',
          },
          {
            id: 'delivery',
            name: 'First edit to live · under ' + r.limitMs + ' ms',
            status: whole === undefined ? 'blocked' : under(whole),
            detail:
              whole === undefined
                ? 'No completed first edit to live measurement.'
                : whole + ' ms from first edit to matching live revision.',
          },
        ],
      },
    ],
  };
}
