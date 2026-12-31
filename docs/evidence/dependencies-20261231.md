# Dependency qualification on 31 December 2026

The [Composer release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267629764) and 13 independent apps used pnpm 12.31.0. The comparison covers all 33 direct Composer packages and 83 direct entries across 17 mini-app manifests. Nested entries count separately because their deployment tools resolve independently. The [npm registry](https://registry.npmjs.org/) comparison used the 22:53 UTC mini-app snapshot and the [23:02 UTC Composer report](https://github.com/loftwah/app-composer/blob/d865a8b5ba6923b38165639844df7677349b3ece/config/dependency-remote.json). Version numbers below describe those snapshots.

## Composer and Maestro

[Manifest](https://github.com/loftwah/app-composer/blob/d865a8b5ba6923b38165639844df7677349b3ece/package.json) · [Lockfile](https://github.com/loftwah/app-composer/blob/d865a8b5ba6923b38165639844df7677349b3ece/pnpm-lock.yaml) · [Support policy](https://github.com/loftwah/app-composer/blob/d865a8b5ba6923b38165639844df7677349b3ece/config/dependency-policy.json) · [Worker settings](https://github.com/loftwah/app-composer/blob/d865a8b5ba6923b38165639844df7677349b3ece/wrangler.jsonc)

Node 24.22.3 and 26.14.0 passed production builds. The final toolchain used Node 26.15.1. The Worker kept its 2026-10-13 date and the `nodejs_compat`, `global_fetch_strictly_public` and `temporal` flags.

| Package | Tested and locked | npm latest | Decision |
| --- | --- | --- | --- |
| `@astrojs/cloudflare` | 15.0.1 | 15.0.1 | Current |
| `@astrojs/react` | 7.1.13 | 7.1.13 | Current |
| `@cloudflare/kumo` | 2.19.0 | 2.22.0 | 2.22.0 failed the exact peer requirement in @emdash-cms/cloudflare 1.8.0. Retry with the next compatible adapter. |
| `@emdash-cms/cloudflare` | 1.8.0 | 1.8.0 | Current |
| `@lucide/astro` | 1.98.0 | 1.98.0 | Current |
| `@resvg/resvg-wasm` | 2.6.2 | 2.6.2 | Current |
| `@tanstack/react-router` | 1.163.2 | 1.172.1 | Match @emdash-cms/admin to keep one React router context. Update both together. |
| `astro` | 7.5.8 | 7.5.8 | Current |
| `emdash` | 1.8.0 | 1.8.0 | Current |
| `jose` | 6.3.1 | 6.3.1 | Current |
| `lucide-react` | 1.98.0 | 1.98.0 | Current |
| `react` | 19.3.1 | 19.3.1 | Current |
| `react-dom` | 19.3.1 | 19.3.1 | Current |
| `three` | 0.188.0 | 0.188.0 | Current |
| `@astrojs/check` | 0.9.12 | 0.9.12 | Current |
| `@cloudflare/vite-plugin` | 2.2.3 | 2.2.3 | Current |
| `@cloudflare/workers-types` | 5.20261229.1 | 5.20261229.1 | Current |
| `@emnapi/runtime` | 1.11.3 | 1.11.3 | Current |
| `@modelcontextprotocol/client` | 2.6.0 | 2.6.0 | Current |
| `@modelcontextprotocol/server` | 2.6.0 | 2.6.0 | Current |
| `@tailwindcss/vite` | 4.3.5 | 4.3.5 | Current |
| `@types/node` | 26.6.12 | 26.6.12 | Current |
| `@types/react` | 19.3.4 | 19.3.4 | Current |
| `@types/react-dom` | 19.3.0 | 19.3.0 | Current |
| `cf` | 1.4.0 | 1.4.0 | Current |
| `jsqr` | 1.4.0 | 1.4.0 | Current |
| `pngjs` | 7.0.0 | 7.0.0 | Current |
| `prettier` | 3.10.3 | 3.10.3 | Current |
| `remotion` | 4.0.553 | 4.0.553 | Current |
| `tailwindcss` | 4.3.5 | 4.3.5 | Current |
| `typescript` | 6.0.3 | 7.1.2 | @astrojs/check 0.9.12 accepts TypeScript 5 or 6. Recheck its peer range before changing majors. |
| `wrangler` | 4.177.0 | 4.177.0 | Current |
| `zod` | 4.6.7 | 4.6.7 | Current |

## Independent apps

Each source link opens the tested manifest at its exact revision. Every installed direct version matched that revision’s lockfile. All listed versions matched npm latest unless the last column names a hold. The nested manifest links show where the additional cf and Wrangler pins live. Each app has its own release checks and recovery point.

| App and manifest | Direct versions | Worker date and flags | Evidence and holds |
| --- | --- | --- | --- |
| [Dock Drop](https://github.com/loftwah/app-composer-dock-drop/blob/65d7afb7f31f379f58278ecabbb01688ab8ec329/package.json) · [lock](https://github.com/loftwah/app-composer-dock-drop/blob/65d7afb7f31f379f58278ecabbb01688ab8ec329/pnpm-lock.yaml) | `cf 1.4.0`, `playwright 1.66.1`, `prettier 3.10.3`, `typescript 7.1.2`, `wrangler 4.177.0` | 2026-12-08  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267665733) |
| [Guestbook](https://github.com/loftwah/app-composer-guestbook/blob/f1c415f06d940e9c1954eb02abcea78366b32db9/package.json) · [lock](https://github.com/loftwah/app-composer-guestbook/blob/f1c415f06d940e9c1954eb02abcea78366b32db9/pnpm-lock.yaml) | `@cloudflare/workers-types 5.20261229.1`, `cf 1.4.0`, `prettier 3.10.3`, `typescript 6.0.3`, `wrangler 4.177.0` | 2026-10-13 `nodejs_compat` | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267651844) The builder uses the TypeScript 6 compiler API. Recheck emit parity before 7.1.2. |
| [Hello](https://github.com/loftwah/app-composer-hello/blob/0a522b7ac7e78859c16533a87f49800b7f46a093/package.json) · [lock](https://github.com/loftwah/app-composer-hello/blob/0a522b7ac7e78859c16533a87f49800b7f46a093/pnpm-lock.yaml) | `@cloudflare/workers-types 5.20261229.1`, `@types/node 26.6.12`, `prettier 3.10.3`, `typescript 6.0.3`, `wrangler 4.177.0`<br>[cloudflare/package.json](https://github.com/loftwah/app-composer-hello/blob/0a522b7ac7e78859c16533a87f49800b7f46a093/cloudflare/package.json) `cf 1.4.0`, `wrangler 4.177.0` | 2026-10-13  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267651844) The builder uses the TypeScript 6 compiler API. Recheck emit parity before 7.1.2. |
| [Launch Kit](https://github.com/loftwah/app-composer-launch-kit/blob/07e9ff3aaafec50efc1b06fa250ab55cbfeeb72a/package.json) · [lock](https://github.com/loftwah/app-composer-launch-kit/blob/07e9ff3aaafec50efc1b06fa250ab55cbfeeb72a/pnpm-lock.yaml) | `cf 1.4.0`, `playwright 1.66.1`, `pngjs 7.0.0`, `prettier 3.10.3`, `typescript 7.1.2`, `wrangler 4.177.0` | 2026-10-13  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267665733) The manifest supports Node 22 only. |
| [LDraw](https://github.com/loftwah/app-composer-ldraw/blob/37fa377010ae057741fd9910677e9132923cc64c/package.json) · [lock](https://github.com/loftwah/app-composer-ldraw/blob/37fa377010ae057741fd9910677e9132923cc64c/pnpm-lock.yaml) | `@excalidraw/excalidraw 0.18.1`, `@modelcontextprotocol/client 2.6.0`, `@modelcontextprotocol/server 2.6.0`, `@types/react 19.3.4`, `@types/react-dom 19.3.0`, `playwright 1.66.1`, `prettier 3.10.3`, `react 19.3.1`, `react-dom 19.3.1`, `typescript 7.1.2`, `vite 8.4.6`, `zod 4.6.7`<br>[cloudflare/package.json](https://github.com/loftwah/app-composer-ldraw/blob/37fa377010ae057741fd9910677e9132923cc64c/cloudflare/package.json) `cf 1.4.0`, `wrangler 4.177.0` | 2026-10-24  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267649378) See the Excalidraw peer and deprecation notes below. |
| [Link Check](https://github.com/loftwah/app-composer-linkcheck/blob/f9e39cf2fc36810f18174fdf63ba2ebe2481775d/package.json) · [lock](https://github.com/loftwah/app-composer-linkcheck/blob/f9e39cf2fc36810f18174fdf63ba2ebe2481775d/pnpm-lock.yaml) | `@cloudflare/workers-types 5.20261227.1`, `cf 1.4.0`, `effect 4.2.3`, `htmlparser2 12.0.0`, `image-size 2.4.0`, `prettier 3.10.3`, `typescript 6.0.3`, `wrangler 4.177.0` | 2026-10-13 `nodejs_compat` `global_fetch_strictly_public` | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267472857) The builder uses the TypeScript 6 compiler API. Recheck emit parity before 7.1.2. Recheck Workers types 5.20261229.1 after the release-age window. |
| [Migration Map](https://github.com/loftwah/app-composer-migration-map/blob/7f4c49d12c479764b59717db8d5b43e51fac05e5/package.json) · [lock](https://github.com/loftwah/app-composer-migration-map/blob/7f4c49d12c479764b59717db8d5b43e51fac05e5/pnpm-lock.yaml) | `cf 1.4.0`, `playwright 1.66.1`, `typescript 6.0.3`, `wrangler 4.177.0` | 2026-10-24  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267665733) TypeScript 7.1.2 rejected the builder’s typescript/bin/tsc import. Change the entry point before retrying. |
| [Paperwork](https://github.com/loftwah/app-composer-paperwork/blob/5df575949a5495e4fc9642e70ed9dd53dabfd108/package.json) · [lock](https://github.com/loftwah/app-composer-paperwork/blob/5df575949a5495e4fc9642e70ed9dd53dabfd108/pnpm-lock.yaml) | `@pdf-lib/fontkit 1.1.1`, `cf 1.4.0`, `pdf-lib 1.17.1`, `pdfjs-dist 6.5.438`, `playwright 1.66.1`, `pngjs 7.0.0`, `typescript 7.1.2`, `vite 8.4.6`, `wrangler 4.177.0`<br>[edge/package.json](https://github.com/loftwah/app-composer-paperwork/blob/5df575949a5495e4fc9642e70ed9dd53dabfd108/edge/package.json) `cf 1.4.0`, `wrangler 4.177.0` | 2026-10-24  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267665733) |
| [Player](https://github.com/loftwah/app-composer-player/blob/c3ecd9c7e9b8e4a34eb5c66586e583ce6a5186e3/package.json) · [lock](https://github.com/loftwah/app-composer-player/blob/c3ecd9c7e9b8e4a34eb5c66586e583ce6a5186e3/pnpm-lock.yaml) | `cf 1.4.0`, `playwright 1.66.1`, `typescript 7.1.2`, `wrangler 4.177.0` | 2026-10-24  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267665733) |
| [Questions](https://github.com/loftwah/app-composer-questions/blob/0008a4f872b9848d3f32f64c97a730c4782c6e30/package.json) · [lock](https://github.com/loftwah/app-composer-questions/blob/0008a4f872b9848d3f32f64c97a730c4782c6e30/pnpm-lock.yaml) | `cf 1.4.0`, `playwright 1.66.1`, `typescript 7.1.2`, `wrangler 4.177.0` | 2026-10-24  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267665733) |
| [Ready Example](https://github.com/loftwah/app-composer-ready-example/blob/f1a068e39c770e0e21a9ad801a162dfe2d89c4cc/package.json) · [lock](https://github.com/loftwah/app-composer-ready-example/blob/f1a068e39c770e0e21a9ad801a162dfe2d89c4cc/pnpm-lock.yaml) | `@cloudflare/workers-types 5.20261227.1`, `prettier 3.10.3`, `typescript 7.1.2`<br>[cloudflare/package.json](https://github.com/loftwah/app-composer-ready-example/blob/f1a068e39c770e0e21a9ad801a162dfe2d89c4cc/cloudflare/package.json) `cf 1.4.0`, `wrangler 4.177.0` | 2026-10-13  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267590655) Recheck Workers types 5.20261229.1 after the release-age window. |
| [Showcase](https://github.com/loftwah/app-composer-showcase/blob/1d2dcd271354987a41ac463cf4c9c96495561cea/package.json) · [lock](https://github.com/loftwah/app-composer-showcase/blob/1d2dcd271354987a41ac463cf4c9c96495561cea/pnpm-lock.yaml) | `@cloudflare/workers-types 5.20261229.1`, `cf 1.4.0`, `prettier 3.10.3`, `typescript 6.0.3`, `wrangler 4.177.0` | 2026-10-13 `nodejs_compat` | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267651844) The builder uses the TypeScript 6 compiler API. Recheck emit parity before 7.1.2. |
| [State](https://github.com/loftwah/app-composer-state/blob/a93eda1fdd271f476c2fbc79442fb3e14b428c4b/package.json) · [lock](https://github.com/loftwah/app-composer-state/blob/a93eda1fdd271f476c2fbc79442fb3e14b428c4b/pnpm-lock.yaml) | `@cloudflare/workers-types 5.20261229.1`, `cf 1.4.0`, `prettier 3.10.3`, `typescript 6.0.3`, `wrangler 4.177.0` | 2026-10-13  | [Release](https://github.com/loftwah/app-composer/issues/11#issuecomment-8267651844) The builder uses the TypeScript 6 compiler API. Recheck emit parity before 7.1.2. |

## Audit and follow-up

- The final dependency audits reported no known vulnerabilities. The affected ws 8 lockfiles moved to 8.23.4. Composer and LDraw retain their verified picomatch 2 and 4 backports. Paperwork retains the verified 4.0.7 backport. Retest each parser and audit before removing a patch.
- Composer’s lockfile still marks ten transitive entries deprecated. EmDash 1.8.0 and its authentication packages bring in arctic and seven @oslojs entries, including two crypto versions. @atcute/repo brings in @atcute/mst. fetch-blob brings in node-domexception. Review these chains with the next upstream updates and exercise sign-in before changing authentication dependencies.
- LDraw’s Excalidraw 0.18.1 graph still includes deprecated sliced 1.0.1 through png-chunks-encode. Older Radix peers declare React support through 18. The editor and export checks passed against React and React DOM 19.3.1. Recheck the graph and editor on the next Excalidraw release.
- For the next review, run `pnpm freshness` in Composer and `node scripts/freshness.mjs --remote` for a current registry comparison. In each independent checkout compare `pnpm outdated -r` with its own lockfile, run its audit and repeat the release checks linked above. Keep package age, build permission and compatibility date decisions local to each repository.

## Integration and recovery

[Composer #321](https://github.com/loftwah/app-composer/issues/321) covers this refresh. The [mounted pair](https://github.com/loftwah/app-composer/commit/5c52762271c2251642505d71e21c3f2d29907756) uses the same app manifests and settings. The two Workers passed local binding tests before upload. The root candidate passed a zero-traffic rehearsal before activation. The public manifest check then matched each installed commit to main. After the next mount change run `node scripts/review-mounted-sources.mjs --record` against the installed pair and confirm both dates and links on [Release](https://composer.loftwah.com/release). Previous Init drafts require review as a complete pair. An arbitrary mix of old and new revisions is refused.

The two standalone [receipt starters](../../examples/release-check/README.md) use Wrangler 4.177.0 and TypeScript 6.0.3. The Effect starter uses 4.2.3. Each downloaded ZIP passed its six tests and local Worker dry run outside any parent Wrangler project. A parent project with a stale configuration redirect interfered with the nested dry run. Use an independent folder for the exported starter.

### Worker compatibility

The dates stayed independent of the local Node selection. Guestbook and Showcase use the Node compatibility flag. Link Check also restricts global fetch to public addresses. The other listed mini apps declare neither flag.

| Date | Apps |
| --- | --- |
| 13 October 2026 | Guestbook, Hello, Launch Kit, Link Check, Ready Example, Showcase, State |
| 24 October 2026 | LDraw, Migration Map, Paperwork, Player, Questions |
| 8 December 2026 | Dock Drop |

The active workerd and Miniflare packages resolve through the Workers SDK toolchain. The reviewed manifests do not use the old Vitest pool, Sandbox 0.x or a separate browser package that needs migration. The existing Node tests remain in place. No new install scripts were approved. The CMS pair stays on 1.8.0. Review the source and release receipts above before rolling back code. A source rollback preserves current data and permissions.
