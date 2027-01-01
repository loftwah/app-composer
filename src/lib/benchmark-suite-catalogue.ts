import { assertBenchmarkSuite } from './benchmark-suite.mjs';

const definitions = import.meta.glob<{ id: string; evidence?: { file?: string } }>([
  '../../benchmarks/suites/*.json',
  '../../benchmarks/cloudflare-composition/cf-compose-01.json',
  '../../benchmarks/cloudflare-composition/cloud-cost-01.json',
  '../../benchmarks/cloudflare-composition/wpsf-01.json',
], { eager: true, import: 'default' });
const committedResults = import.meta.glob('../../benchmarks/results/*.json', { eager: true, import: 'default' });

const packIds = new Set(Object.values(definitions).map(spec => spec.id));

export function cataloguePackId(id: string | null) {
  return id && packIds.has(id) ? id : undefined;
}

export function benchmarkSuiteCatalogue() {
  return Object.entries(definitions)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([path, spec]) => {
      const results = committedResults[`../../${spec?.evidence?.file}`];
      return {
        file: path.split('/').at(-1) ?? path,
        inCloudflareDirectory: path.startsWith('../../benchmarks/cloudflare-composition/'),
        spec,
        results,
        summary: assertBenchmarkSuite(spec, { results }),
      };
    });
}
