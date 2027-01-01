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
  scheduler: { github: 'Keep GitHub', pilot: 'Try Depot CI' },
  os: { linux: 'Linux', macos: 'macOS', windows: 'Windows' },
};

const defaults = { symptom: 'none', owner: 'personal', scheduler: 'github', os: 'linux' };
const recommendations = {
  measure: ['Time one run', 'Write down how long the job queued, then time each step.', '/articles/ci-production-infrastructure#try-it', 'Read the CI investigation'],
  keep: ['Keep your current runner', 'Time the step you’re waiting on before changing runners.', depotDocs.github, 'GitHub Actions billing'],
  'github-runners': ['Try one Depot GitHub Actions runner', 'Run the same commit on both runners. Compare wait time and job time.', depotDocs.runners, 'Depot runner setup'],
  'depot-ci': ['Try one Linux job in Depot CI', 'Time the same build or test in Depot CI and in your current setup.', depotDocs.ci, 'Depot CI quickstart'],
  'container-builds': ['Try Depot Container Builds', 'Time the first build and a repeat. Then change one source file and time it again.', depotDocs.containers, 'Container Builds setup'],
};

/** @param {URLSearchParams | FormData} params */
function readChooser(params) {
  const values = { ...defaults };
  for (const name of /** @type {(keyof typeof defaults)[]} */ (Object.keys(defaults))) {
    const options = depotChooserOptions[name];
    const candidates = params.getAll(name);
    if (!candidates.length) continue;
    const [candidate] = candidates;
    if (candidates.length !== 1 || typeof candidate !== 'string' || !Object.hasOwn(options, candidate))
      return { ...defaults };
    values[name] = candidate;
  }
  return values;
}

/** @param {URLSearchParams | FormData} params */
export function depotChooser(params) {
  const choices = readChooser(params);
  const { symptom, owner, scheduler, os } = choices;
  const keepGitHub = scheduler === 'github';
  const route = depotFit({ measured: symptom !== 'none', containerWorkload: symptom === 'container', owner, keepGitHub, os }, symptom);
  const [heading, hint, href, label] = recommendations[route];
  const personalRunner = route === 'keep' && symptom === 'runners' && owner === 'personal' && keepGitHub;
  return { choices, heading, hint: personalRunner ? 'Depot runners require a GitHub organisation' : hint, href, label };
}
