// Publish only the reviewed standalone files. Local installs and credentials stay out.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {zip} from './package-extension.mjs';
import {writePackageArtifact} from './package-get-ready.mjs';

export function packageReceipts(root){
 const names=['package.json','pnpm-lock.yaml','pnpm-workspace.yaml','tsconfig.json','wrangler.jsonc','contract.ts','index.ts','check.test.mjs','.gitignore'];
 return ['plain','effect'].map(kind=>{
  const from=join(root,'examples/release-check',kind);
  const dest='public/downloads/receipt-'+kind+'.zip';
  const files=names.map(name=>[name,readFileSync(join(from,name))]);
  files.push(['ready.mjs',readFileSync(join(root,'scripts/receipt-ready.mjs'))]);
  files.push(['README.md',Buffer.from('# Check a release receipt\n\nOpen this folder in a terminal. Run `node ready.mjs` to check local tools. Review the package and lock before installing. Use `pnpm install --frozen-lockfile`, then `pnpm test` and `pnpm build`. The build is a local dry run. Run `pnpm exec wrangler dev --local` and open /check?scenario=timeout on the printed local address. The example uses fictional data. No cloud account required.\n\n[Compare both implementations](https://github.com/loftwah/app-composer/tree/main/examples/release-check)\n')]);
  writePackageArtifact(join(root,dest),zip(files));
  return dest;
 });
}
