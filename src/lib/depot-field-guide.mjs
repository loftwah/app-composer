import { depotFit } from '../../benchmarks/depot-fit/policy.mjs';

export const depotFieldGuide = {
  path: '/articles/depot-field-guide',
  title: 'When should I use Depot?',
  description: 'Pick the slow part of your CI. Compare GitHub Actions runners, Depot CI and Container Builds with real run receipts.',
  cover: '/depot-field-guide/cover.jpg',
};

export const depotDocs = {
  runners: 'https://depot.dev/docs/github-actions/overview',
  ci: 'https://depot.dev/docs/ci/quickstart',
  containers: 'https://depot.dev/docs/container-builds/overview',
  pricing: 'https://depot.dev/pricing',
  github: 'https://docs.github.com/en/actions/concepts/billing-and-usage',
};

export const depotChooserOptions = {
  symptom: {
    none: 'I haven’t timed it yet',
    runners: 'Runner queue or job execution',
    container: 'Docker layers or Arm emulation',
    orchestration: 'Serial steps or Linux CI debugging',
    external: 'Deploy, approval or downstream service',
  },
  owner: { personal: 'Personal account', organisation: 'Organisation' },
  scheduler: { github: 'Keep GitHub Actions', pilot: 'Try an isolated Depot CI job' },
  os: { linux: 'Linux', macos: 'macOS', windows: 'Windows' },
};

const defaults = { symptom: 'none', owner: 'personal', scheduler: 'github', os: 'linux' };
const recommendations = {
  measure: ['Time one run', 'Queue, setup, build, test, upload and deploy', '/depot-academy/linkarooie#ci', 'Try the queue-time exercise'],
  keep: ['Keep your current runner', 'Time the slow step and check the existing compute bill', depotDocs.github, 'GitHub Actions billing'],
  'github-runners': ['Try one Depot GitHub Actions runner', 'Same commit · Queue time · Job time', depotDocs.runners, 'Depot runner setup'],
  'depot-ci': ['Try one Linux job in Depot CI', 'Build or test · Compare with your current run', depotDocs.ci, 'Depot CI quickstart'],
  'container-builds': ['Try Depot Container Builds', 'Same Dockerfile · Cold build · Warm build · Source-only edit', depotDocs.containers, 'Container Builds setup'],
};

function readChooser(params) {
  const values = { ...defaults };
  for (const [name, options] of Object.entries(depotChooserOptions)) {
    const candidates = params.getAll(name);
    if (!candidates.length) continue;
    const [candidate] = candidates;
    if (candidates.length !== 1 || typeof candidate !== 'string' || !Object.hasOwn(options, candidate))
      return defaults;
    values[name] = candidate;
  }
  return values;
}

export function depotChooser(params) {
  const choices = readChooser(params);
  const { symptom, owner, scheduler, os } = choices;
  const keepGitHub = scheduler === 'github';
  const route = depotFit({ measured: symptom !== 'none', containerWorkload: symptom === 'container', owner, keepGitHub, os }, symptom);
  const [heading, hint, href, label] = recommendations[route];
  const personalRunner = route === 'keep' && symptom === 'runners' && owner === 'personal' && keepGitHub;
  return { choices, heading, hint: personalRunner ? 'Depot runners require a GitHub organisation' : hint, href, label };
}
