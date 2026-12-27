# Can the two apps use the file you downloaded?

[Download Ring market](https://composer.loftwah.com/benchmarks/suites#flow-proof) into an empty folder. Keep the filename `ring-market.json`. The market has three links and a visitor book. The question here is whether both apps can read their settings and accept a second update without adding duplicate links.

The [FLOW-01 test](https://github.com/loftwah/app-composer/blob/02215c74b3da93125ce24b1e1078f956c0a9c9bb/benchmarks/suites/flow-01.json) checks the editor. This separate exercise runs the actual Guestbook and Linkarooie handlers with temporary keys, in-memory SQLite and a local substitute for object storage. It uses no Cloudflare account. It leaves the downloaded file and source directories in place and discards the temporary stores.

## Prepare the three sources

Use a fresh terminal in that folder with Git, tar, Node 26.14.0 and pnpm 12.25.1. These commands fetch public source and install dependencies. Review the pinned revisions before running their code. The first checkout omits unrelated artwork. Each app needs its complete revision for Git archive.

```sh
set -e
mkdir app-composer app-composer-guestbook app-composer-showcase
git -C app-composer init -q
git -C app-composer remote add origin https://github.com/loftwah/app-composer.git
git -C app-composer sparse-checkout set benchmarks config lib patches scripts src/lib src/plugins tests
git -C app-composer fetch --filter=blob:none --depth=1 origin 02215c74b3da93125ce24b1e1078f956c0a9c9bb
git -C app-composer switch --detach FETCH_HEAD

git -C app-composer-guestbook init -q
git -C app-composer-guestbook fetch --depth=1 https://github.com/loftwah/app-composer-guestbook.git c95cacdbf75278180fba0aef6bd214fd88e55c44
git -C app-composer-guestbook switch --detach FETCH_HEAD
git -C app-composer-showcase init -q
git -C app-composer-showcase fetch --depth=1 https://github.com/loftwah/app-composer-showcase.git da250c878ba104d2fbe089f2356d96344beb3171
git -C app-composer-showcase switch --detach FETCH_HEAD

cd app-composer
pnpm install --frozen-lockfile --ignore-scripts
```

## Run the checks

Stay in the app-composer directory. The checks below can run offline. The first command verifies the downloaded bytes before turning the blueprint into the same text Init gives an agent. The text stays in a file. No agent executes it.

```sh
node --input-type=module <<'JS' > ring-market.txt
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {handoff} from './src/lib/spec.mjs'
const bytes = readFileSync('../ring-market.json')
if (createHash('sha256').update(bytes).digest('hex') !== '8b630685d8828a1c121105550a312c14942fccf74c82b632d4c3e9eec20634ea') {
  throw Error('Different blueprint. Keep your copy and download the original Ring market file.')
}
console.log(handoff(JSON.parse(bytes)))
JS
GIT_NO_LAZY_FETCH=1 node tests/init-pair.integration.mjs --handoff ring-market.txt
node benchmarks/runner.mjs --suite FLOW-01 > flow-01-result.json
```

On 26 December 2026, the local check read both saved configurations, refused the other app’s key in both directions and applied the links twice without increasing the count. FLOW-01 passed six checks. Open the [local result viewer](https://composer.loftwah.com/benchmarks/suites#local-result), select FLOW-01 and compare your file with the published checks.

If the local check stops, confirm the three revisions, complete app files at those revisions and the dependency install. Keep the original file for comparison. Never put a production key into this exercise.

This is partial evidence for [portable builds](https://github.com/loftwah/app-composer/issues/600). It leaves a separate Cloudflare installation, real identity and storage, recovery and a second independent rebuild untested. Those belong to [the full challenge](https://composer.loftwah.com/benchmarks/suites#self-rebuild).
