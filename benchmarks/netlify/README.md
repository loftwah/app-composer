# Can the organiser change an event twice?

**Keep the handoff and improve recovery.** In the [working builder](https://maestro.loftwah.com/init), a second title can coexist with the original map and a guestbook that has its own name. An older handoff used to return five possible causes without telling the operator which one mattered. The local check now identifies versions it can safely refer back to Init for review. It still refuses the file.

[Open NETLIFY-01 in Benchmarks Studio](https://maestro.loftwah.com/benchmarks/suites#netlify-01) · [Comparison request](https://github.com/loftwah/app-composer/issues/1058) · [Source review](sources.md)

## Repeat the Composer side of NL-J03

On 26 December 2026 UTC the [released builder](https://github.com/loftwah/app-composer/issues/11#issuecomment-8081843655) served [37c36294](https://github.com/loftwah/app-composer/tree/37c36294b68cfa4d20804048d9985d08ad2735d1). The scripted brief used fictional Harbour night, a Map link on example.test and a guestbook called Shoreline photos. The organiser wanted to change the event title, keep the other choices and restore the first version.

From that checkout with frozen dependencies, the [browser check](../../tests/init-pair-recovery.browser.mjs) visits the public builder signed out. It blocks writes to the site. Set PLAYWRIGHT_MODULE to your installed Playwright entry point if necessary. For local execution keep existing [Guestbook](https://github.com/loftwah/app-composer-guestbook/tree/3544c8bdfd7264ebce2ec592a15176eea088440b) and [Showcase](https://github.com/loftwah/app-composer-showcase/tree/a65c7e6db2afce7ed749ecf0aa2569818fc7c2ff) Git repositories beside Composer or specify GUESTBOOK_ROOT and SHOWCASE_ROOT. Stop if [the live revision](https://maestro.loftwah.com/build.json) differs and record a new baseline before repeating.

```sh
trial=$(mktemp -d)
INIT_EVIDENCE="$trial" node tests/init-pair-recovery.browser.mjs https://maestro.loftwah.com
node tests/init-pair.integration.mjs --handoff "$trial/recovered-390.txt" --remix "$trial/remix-390.txt"
node tests/init-pair.integration.mjs --handoff "$trial/remix-390.txt" --remix "$trial/recovered-390.txt"
```

| Observation | Result and boundary |
| --- | --- |
| Public Init preview and local draft | Chromium 320 and 1366, WebKit 390, Playwright 1.65.1. All three preserved edits on decline, rejected a foreign repository, compared two older commits, exported the reviewed specification and reopened Harbour night two. The full browser process took 7.796 seconds. |
| Export into both real handlers | Node 26.14.0, Git 2.50.1, macOS arm64. The WebKit handoff ran in temporary local stores. Applying the revision twice preserved the card count and read back settings in 0.254 seconds. The reverse direction in a separate fresh pair passed in 0.231 seconds. This rehearses a configuration change, not a production rollback. |
| Recovery after refusal | Same old pair 0709b77a and d871cba6, same CLI and bytes, SHA-256 0fc41b167242ca5720b1b87f0a47b12cb76e31ab405002234e1e92f635c04a46. The first refusal lacked a next action. [The revised check](https://github.com/loftwah/app-composer/commit/2c960556736eabba8a4245320d582a1baa6c3728) names the earlier versions as the problem and points to the saved draft or JSON import. The [regression](../../tests/netlify-01.test.mjs) also distinguishes JSON from handoff text and withholds upgrade advice for foreign sources. |

One scripted run per direction. These times include process startup. No participant time, hosted region, invoice, independent comprehension, agent performance gain or live customer release was measured. No new grant, paid call or Netlify credit was used. The existing site's attributable operating cost is unknown.

## What the eight passes mean

Run `node benchmarks/runner.mjs --suite NETLIFY-01` locally. The [cases](cases.json) include planning estimates in minutes per attempt, issue numbers for owners, missing prerequisites and negative examples. Each [SHA-256](frozen.json) covers the common brief and one case in JSON file key order, serialised by the [suite](../suites/netlify-01.mjs). Compare the [recorded run](../results/netlify-01.json) at its named commit. Changing a requirement needs a reviewed new edition. Each rule accepts a complete synthetic record and rejects each missing or failed observation, including privacy and authority. It cannot authenticate a reviewer's assertions.

The rehearsal above covers one source handoff. The other product journeys and all Netlify trials remain unrun. A researcher must first have matching access, an approved budget and an agreed account, plan, region, release, exact prompt, asset rights, model, toolchain, permitted endpoints and recording scope. Recheck current tariffs and access. Preserve failures and stop on leaks, hidden writes or unapproved spending.

For a comparison, use at least three paired attempts per executable case, alternate order, separate newcomers, returning creators and developers, and report raw observations, range and median. Keep the model, permissions, tools and harness fixed for a before/after claim. Record provider-specific differences, unavailable stages and missing measurements explicitly. Report attention, useful outcomes and costs separately. Do not rank a product on an unavailable feature outside its scope.

## Optional AXIS comparison

Source only. [AXIS 1.22.1](https://github.com/netlify/axis/blob/193e3c0af0f2397e18c4ba0c6a3946f0ba2d7d2a/package.json) is [MIT licensed](https://github.com/netlify/axis/blob/193e3c0af0f2397e18c4ba0c6a3946f0ba2d7d2a/LICENSE). Its [judge](https://github.com/netlify/axis/blob/193e3c0af0f2397e18c4ba0c6a3946f0ba2d7d2a/src/scoring/judge.ts) can use the same agent. A second opinion is not guaranteed. Model calls, repeated attempts and judging need separate cost approval. [Default weights](https://axis.run/scoring/) are configurable.

| Dimension | Evidence the reviewer should request |
| --- | --- |
| Goal achievement, 40% | Reopen the edited title, compare the map and guestbook settings and undo the change. |
| Service, 20% | Find the correct handoff command and record the denial of stale inputs. |
| Environment, 20% | Identify both local repositories, prerequisites, costs and the boundary before deployment. |
| Agent, 20% | Explain the refusal, preserve the original and seek the owner's review before replacing sources. |

For a previously authorised local export only, pass the [manifest](https://github.com/netlify/axis/blob/193e3c0af0f2397e18c4ba0c6a3946f0ba2d7d2a/src/types/report.ts) JSON text to [axisCoverage](axis.mjs). Use one agent per file and scenario keys NL-J01 through NL-J08. The adapter counts failed, incomplete and judged attempts. It reads no linked files and emits no scores, prompts or paths. Even a manifest can contain configuration, prompts and embedded files. Keep it and raw transcripts private.

Ask an uninvolved reviewer to reconstruct what changed, who could act, rejected alternatives, actual cost, release identity and reversal. Record unknowns. No AXIS execution, human review result or composite is claimed. [Discovery](https://github.com/loftwah/app-composer/issues/376) and [tool quality](https://github.com/loftwah/app-composer/issues/426) own follow-up.
