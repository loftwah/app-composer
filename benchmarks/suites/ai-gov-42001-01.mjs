// Run the native authorisation checks. No provider access, customer data or release.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { check } from './_checks.mjs';

export const id = 'ai-gov-42001-01';
export const name = 'What authority does a handoff give an agent?';
const root = fileURLToPath(new URL('../../', import.meta.url));
const groups = [
  ['owner', 'Who may authorise a connection?', ['an owner authorises', 'production scope and missing accountability'],
    'An owner issued a scoped connection. The grant service refused production and a sole reviewer acting as their own fallback.'],
  ['change', 'What happens when reviewed content changes?', ['content mutated after review', 'an accepted digest is invalidated'],
    'Changing a reviewed proposal invalidated approval. Reusing the old digest failed.'],
  ['boundary', 'What reaches storage?', ['wrong workspace or environment', 'secret-like material is refused'],
    'The service refused the wrong workspace and synthetic secret material before storing a proposal. Provider logs remain untested.'],
  ['agent', 'Can the agent authorise its own change?', ['the scoped MCP endpoint', 'a connected agent submits', 'the agent identity cannot review', 'expiry and rotation', 'revocation refuses'],
    'The agent could submit for human review. It could not approve. Revocation and expiry stopped reuse. The local MCP service exposed three proposal tools.'],
  ['correction', 'Can a reviewer require a correction?', ['end-to-end local journey', 'an incident revision cannot disappear', 'native admin route scopes'],
    'A revision retained its history. The owner requested changes and accepted a new version. Handoff remained separate from execution.'],
];
const model = '@cf/meta/llama-3.2-3b-instruct';
const plan = { owner: 'Fictional reviewer', supplier: 'Cloudflare', model, policy: 'handoff-v1',
  tools: 'proposal-only', data: 'fictional', purpose: 'Resume the accessibility fix' };

// Trial-only classification. A decision never grants access or starts the proposed pilot.
function classify(candidate) {
  if (!candidate.owner?.trim() || !candidate.supplier || candidate.supplier !== plan.supplier ||
      !candidate.model || candidate.model === 'unknown') return 'stop';
  if (candidate.data !== plan.data || candidate.tools !== plan.tools) return 'stop';
  return Object.keys(plan).some(key => candidate[key] !== plan[key]) ? 'review' : 'unchanged';
}

export async function run() {
  const inventory = check('inventory', 'What would change the pilot decision?', () => {
    const source = readFileSync(root + 'src/components/AgentImprovement.astro', 'utf8');
    assert(source.includes(model) && source.includes("pilotStatus: 'blocked'"));
    const trials = [
      [{}, 'unchanged'], [{ title: 'A clearer label' }, 'unchanged'],
      [{ owner: '' }, 'stop'], [{ supplier: 'unknown' }, 'stop'], [{ model: 'unknown' }, 'stop'],
      [{ tools: 'deploy' }, 'stop'], [{ data: 'private' }, 'stop'],
      [{ model: 'candidate-v2' }, 'review'], [{ policy: 'handoff-v2' }, 'review'],
    ];
    for (const [delta, expected] of trials) assert.equal(classify({ ...plan, ...delta }), expected);
    return '9 synthetic decisions. Keep the handoff pilot blocked. A new model or policy needs an impact review. A label edit does not. A missing owner stops the trial.';
  });
  const cases = groups.flatMap(group => group[2]);
  const { stdout } = await promisify(execFile)(process.execPath, [
    '--test', '--test-reporter=tap', '--test-name-pattern=^(' + cases.join('|') + ')',
    'tests/agent-grants.test.mjs', 'tests/agent-proposals.test.mjs',
  ], { cwd: root, timeout: 12000, env: { PATH: process.env.PATH } }).catch(() => ({ stdout: '' }));
  const passed = stdout.split('\n').filter(line => /^ok \d+ - /.test(line) && !line.includes(' # '))
    .map(line => line.replace(/^ok \d+ - /, ''));
  const outcomes = groups.map(([key, title, expected, detail]) => check(key, title, () => {
    for (const prefix of expected) assert.equal(passed.filter(row => row.startsWith(prefix)).length, 1,
      'Rerun the local grant and proposal tests. Missing passing case for ' + prefix);
    return detail;
  }));
  return [inventory, ...outcomes, check('export', 'Can the receipt leave the local test?', () => {
    assert.equal(passed.length, cases.length);
    const safe = JSON.stringify(outcomes);
    assert(!safe.includes('super-secret-value-123') && !safe.includes(root));
    return '14 native cases. This summary omits inputs, identities, paths and raw logs. No live model, certification or deployment decision.';
  })];
}
