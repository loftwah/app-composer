export const symptoms = {
  runners: 'A job waits for a runner or spends most of its time executing on the runner.',
  container: 'A Docker or OCI image build is dominated by layer builds, cache misses or architecture emulation.',
  orchestration: 'Independent steps run in sequence, or the team needs to run and debug an entire CI workflow outside GitHub scheduling.',
  external: 'Time is lost in deployment, approval, a downstream service or a broken build that faster compute cannot fix.',
  none: 'There is no reliable bottleneck measurement or the description is about an already fast or infrequent job.',
};

/**
 * @param {{measured: boolean, containerWorkload: boolean, owner: string, keepGitHub: boolean, os: string}} facts
 * @param {string} symptom
 */
export function depotFit(facts, symptom) {
  if (!Object.hasOwn(symptoms, symptom) || symptom === 'none' || !facts.measured) return 'measure';
  if (symptom === 'external') return 'keep';
  if (symptom === 'container') return facts.containerWorkload ? 'container-builds' : 'measure';
  if (symptom === 'runners' && facts.keepGitHub) return facts.owner === 'organisation' ? 'github-runners' : 'keep';
  if (!facts.keepGitHub && facts.os === 'linux') return 'depot-ci';
  return 'keep';
}
