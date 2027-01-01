# Engineering baseline

Use the [runtime policy](../config/dependency-policy.json) for local development.
Generated sites and independently released Workers own their package pins.

Node 24 support now includes the actual reviewed GitHub CLI/pnpm archive
preparation and the exact maintained Hello reference-tool install, with repeat
reuse. Real qualification exposed a Node 24 reserved-directory copy failure
and a Hello/Composer Wrangler pin mismatch; both were fixed before widening the
three Get Ready guards. Node 26.13.0 also passes the complete retained suite,
including the previously runtime-gated owned-tool, workspace-tool and cleanup
fixtures. Runtime-gated fixtures run on every declared line rather than
skipping. The same reviewed range is declared in the root, core and MCP
manifests and the existing dependency policy; the independent generated-site
recipe retains Node 22.
Exact checks, failed/negative evidence, source identities and remaining limits are in [the Node runtime decision](node-runtime.md).

A local package-manager change would need its own install/check/build/package
comparison; no Bun comparison was performed.

## Delivery budget

Measured on this host on 13 November 2026 for the routine release path:

| Stage | Observed |
| --- | --- |
| `check:types` (source checks + Astro check, 668 files) | 21s |
| `lint` + `format:check` | 3s |
| Retained behavioural suite | 30s |
| Full `pnpm check` | 46s |
| `pnpm build` (artifact + publication guard) | 11s |
| Worker upload | 20–83s |
| Post-upload source/sharing/privacy/archive gates | ~20s |

These timings describe the November run. The [release clock](../lib/delivery/release-timing.mjs)
and [deployment command](../scripts/deploy.mjs) define the current budget.

## Cloudflare Oxlint pilot, 22 November 2026

The isolated pilot used Composer source `9a13fef3450e08ff88b46d762948074ce963ea51`
on arm64 macOS with Node 26.13.1 and TypeScript 6.0.3. The disposable
installation used pnpm 12.8.1 with install scripts disabled and exact pins
`@cloudflare/oxlint-config@0.1.0`, `oxlint@1.94.0` and
`tsrs@0.25.0-ts7.1.0-beta`. The lockfile SHA-256 was
`fcf51ad538768d816bc0ef6912e69c58152fd81add0758fc8cde01eef1f0b256`.
[Issue #1041](https://github.com/loftwah/app-composer/issues/1041)

| Check | Three warm runs, wall time and peak RSS | Observed coverage |
| --- | --- | --- |
| `pnpm lint` | 1.94–2.06s, 481–517 MiB | Passed the current semantic and generated-source lint scope. |
| `pnpm exec astro check` | 13.01–14.89s, 2,131–3,423 MiB | Zero errors across 963 files after generating the ignored inputs. |
| Plain Oxlint | 0.05s, 72 MiB | One unused launcher function in the seven-file comparison. |
| Cloudflare preset with tsrs lint | 0.26–0.34s, 267–277 MiB | 132 brace-style reports and five legitimate console uses, alongside checked type-boundary findings. |
| Preset with tsrs `--type-check` | 0.48–0.50s, 534–535 MiB | Two extra compiler diagnostics under the site template excluded by the Composer TypeScript config. |

The sample was `src/worker.ts`, `src/middleware.ts`, `src/pages/api/media-agent.ts`,
`src/browser/launcher.ts`, `src/plugins/miniapps/share-card.tsx`,
`scripts/check-fast.mjs` and `src/components/AppLauncher.astro`. The preset
used `defineConfig({ ...cloudflare })`, the isolated tsrs binary on `PATH`,
and `oxlint --disable-nested-config -c <isolated-config> <sample>` from the
checkout root. Add `--type-check` to reproduce the compiler comparison.
The bundled preset requires the root config for type-aware mode and rejects
parent-relative file arguments. [Cloudflare preset instructions](https://github.com/cloudflare/oxlint-config#usage)

Temporary fixtures proved the preset detects floating promises, misused async
callbacks, unsafe `any` and incomplete union handling. Astro caught the seeded
`.astro` type error, and Oxlint skipped the file. The preset caught an undefined
JavaScript variable. The unresolved JavaScript import went undetected by the
evaluated commands.

The full preset and beta compiler gate are deferred. The measured promise,
unsafe-value and exhaustiveness rules can be evaluated individually under
`#175` before proposing a rule for Composer or a generated app. The current
Astro compiler and release commands remain the project gates.

## Checked source and independent distributions

The content model, calendar rules and generated-site application helpers are
maintained as readable `.mts` TypeScript. Their `.mjs` runtime distributions and
`.d.mts` declarations come from the same strict TypeScript 6.0.3 program. Run
`pnpm source:write` after editing them, then `pnpm check`. Normal checks reject
stale emitted bytes and do not rewrite them. Composer's model/recipe gate is
`scripts/content-source.mjs`; a generated project owns its copy of
`scripts/build-source.mjs` and its source/configuration/dependency boundary.

Get Ready uses the same strict compiler for `lib/get-ready/domain-report.mts`,
`preferences.mts` and `input-fields.mts`. Edit the TypeScript and run
`node scripts/content-source.mjs --write`. The public declarations and JavaScript
come from those sources. The core and MCP archives include the shared field and
timestamp checks without a runtime compiler. Run
`node --test tests/get-ready-inputs.test.mjs tests/readiness-package.test.mjs`
to exercise malformed reports and install the archive in an isolated consumer.

The reviewed app-setting model, saved-stack store, activation planner and
app-owned configuration transport are maintained in `src/lib/{app-settings,
stacks,stack-activation,app-configuration}.mts`. The closed Creator source gate
uses strict Worker-compatible globals and the pinned D1 types. Its same-path
JavaScript and declarations come from that actual implementation; normal dev,
type and build commands reject stale bytes. Incoming documents, stored JSON and
remote acknowledgments remain unknown until runtime validation. Immutable
Guestbook resource references survive publication reads; corrupt snapshots never
fall back to the private draft. A publication validator returns the original
validated JSON object, retaining legacy optional fields, ordering and social-image
identity. Only an editable draft copy receives normalized defaults. SQL transactions, actor predicates, revision
checks and exact publication bytes retain their existing release boundary.

The Node operator still imports `scripts/app-configuration.mjs`: its existing
validated specification planner remains a small JavaScript tooling exception,
and it re-exports the checked Worker-safe transport. No Worker imports Node-only
operator code. The compiler fixture checks every Creator author, rejects Node
globals and proves that errors cannot replace any distribution. Real SQLite and
transport negatives cover prototype-key selectors, corrupt persisted data,
source/target validation, partial outcomes and malformed/lost acknowledgments.
Every actual operator/activation write checks both standalone and mounted source
identities after awaited credentials and workspace guards, then rechecks workspace
authority after those HTTP waits. The validated plan is frozen against guard
mutation. Sequential checks remain snapshots, not an atomic remote source/CAS
guarantee. A lost acknowledgement leaves an app write unconfirmed; no automatic
retry or rollback is performed. This transport is separate from native resource
apply and is never implicitly called by Publish.

Root `pnpm check` runs generated-source checks, Astro type checking and scoped
semantic lint. Run `pnpm format:check` separately for the files listed in
`scripts/creator-format.mjs`. After editing Creator source, use `pnpm format`
and `pnpm source:write` to update the maintained files and emitted output.

Use `pnpm check:fast -- tests/<area>.test.mjs` to run selected tests.
`pnpm test` covers access, untrusted input, publication, promotion and live
verification. `pnpm test:all` runs the full retained suite on demand.

Generated projects validate imported model JSON before typed presentation. They
carry their own source, emitted files, compiler configuration, native editor,
behavior tests and lockfile. The project-file allowlist and provenance capture
all of these files; no runtime import reaches back into Composer or Woodhouse.

Generated projects separate strict Worker globals (`tsconfig.worker.json`),
browser/React globals (`tsconfig.browser.json`), shared application emission
(`tsconfig.source.json`) and Astro checking (`tsconfig.json`). `astro build`
is preceded by the explicit checker. Types, distribution parity, semantic
unused-local/parameter lint, pinned Prettier 3.9.10 with Astro support and Node
behavior tests form `pnpm check`. This scoped semantic lint is not an ESLint
claim. Formatting covers maintained application/configuration/check sources;
generated JS/declarations are excluded because their compiler owns formatting.

Hello `07ba881` and Carry / forward `6ac4732` use their independently committed
strict Worker/browser emission scripts. Get Ready now runs the exact tracked
`build-source.mjs --check` from its frozen reviewed snapshot with the stripped
test environment before Wrangler. Any checker failure or tracked-file mutation
refuses the operation. A selected reference owns its compiler dependencies;
installing the packed Get Ready core requires no compiler or Composer runtime.
Explicit tool preparation verifies that reference's exact reviewed TypeScript
pin is present locally when the tracked checker exists. An incomplete owner
installation is preserved and refused; ordinary checks do not install or retry.

## Source checks on 1 January 2027

The [coverage snapshot](runtime-source-coverage.md)
records Composer `0f161aa0` and the thirteen independent app revisions. Run
`node scripts/source-coverage.mjs --probe .` to check the current checkout.
The [runtime test](../tests/runtime-js.test.mjs) detected a wrong assignment
in each of 90 JavaScript roots, including the Access and usage implementations.
Across Composer, 875 of 1,069 files were direct strict roots. Another 41 matched
checked output and nine passed in the assembled site. One was a reviewed dependency.

In the thirteen apps, 173 of 251 implementations were direct strict roots.
Separate checks covered 72 more. The other six were identical copies of the
reviewed web-vitals bundle. The earlier [bridge inventory](runtime-source-coverage.md#earlier-inventory)
retains the original six revisions and compiler commands.

New content projects run their [`check:runtime` script](../lib/content-model/site-template/package.json) during both lint and type checking.
That command checks the Worker and React editor with their respective no-emit
configurations. The generator captures the template files and records their
hashes when it creates the project. The Get Ready packages ship their own
project module and follow the normal source revision checks at release.

## Explicit scope and remaining work

At this snapshot, [#175](https://github.com/loftwah/app-composer/issues/175)
still had 143 first-party Composer files to cover or review individually.
Start with the Worker imports for builder navigation and Prints downloads.
Six mini-apps still lacked separate lint and formatting checks. A successful
package import establishes consumer compatibility only for the tested path.

The content-site `deploy` command continues to refuse its local placeholder
configuration. Checking/building a generated project does not establish customer
authentication, resources, deployment, editing acceptance or recovery. Existing
projects are never updated by regenerating a recipe. Actual release identities
and live acceptance belong in #11 and the owning issue.

Focused development checks:

```sh
node scripts/content-source.mjs --check
pnpm lint
pnpm format:check
node scripts/creator-source.mjs --check
node --test tests/readiness-package.test.mjs
```

## Dev server React islands

Reviewed 2026/10/25. An earlier Astro 7.4.2 observation reported `Invalid hook
call` on `/effect`. It does not reproduce on the current toolchain (Node 22.23.4,
Astro 7.4.2, React 19.3.1, `@astrojs/react` 7.1.1). Headless Chromium loaded
`/effect`, `/ready`, `/me`, `/people` and `/demo` with no page errors and no React
hook warnings; the `/effect` island hydrated, accepted a click on "Run check" and
moved its live status from "Ready to run the recorded check." to
"Step 1 of 5: Request validated." No speculative change was made.

Reproduce with the built-in launcher and a headless browser:

```sh
pnpm dev                     # prints the 127.0.0.1:4321 address, then `pnpm exec astro dev stop`
```

A single `Invalid hook call` can still indicate two React copies in a consumer's
dependency tree. Nothing in this check proves otherwise for a composed or mounted
app; it establishes the standalone dev server only.

### Reviewing a simpler implementation

For a project or template change, count all decisions in the same authored files, including callbacks. Preserve untrusted input checks and replay the real failure before comparing sizes. [Share and Hello](../benchmarks/operations/simplicity/README.md) show why a smaller function can still cost more bytes.
