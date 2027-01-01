# Local delivery journey

This page describes the local-first release path for App Composer. It is one executable journey, not a hosted CI product and not a second deployment engine:

```
focused checks → optional preview candidate and review → authorised release → independently verified result
```

Maestro’s production release uses the guarded repository command. You can run
optional project checks separately on the machine or hosted provider you choose.

## Read the two clocks

Set `COMPOSER_FIRST_EDIT_AT` to the UTC time of the first relevant edit and keep it through retries. The guard has its own `status`. Read `notes.firstEditToLiveStatus` for the full time to verified source. A missing start or an unverified revision leaves it unavailable. On older receipts compare the recorded first-edit duration with the applicable limit only when that duration exists.

For routine work finish the affected journey inside the same 120 seconds. Reaching 120 seconds counts as an overrun. Record the observed delay and the next fix on the owning issue. A verified upload can still miss the target.

## Prerequisites

- Use the repository’s pinned Node and pnpm versions and install
  dependencies with `pnpm install --frozen-lockfile`.
- Git has the intended `origin`. Candidate and release require the exact commit
  on the remote branch. Release requires clean, pushed `main`.
- Use an authorised Cloudflare session for the release. Checks and candidate
  builds do not deploy.

## Choose where checks run

Init saves the choice with your app specification and carries it into the
handoff. The saved choice grants no access and starts no job.

| Mode | What it does |
| --- | --- |
| Local (default) | You or your agent run the project’s checks in its checkout. Older specifications with no choice still use Local. |
| GitHub Actions | Download the manual workflow to `.github/workflows/maestro-checks.yml` in your project. GitHub schedules it. Use an authorised repository with Actions enabled. |
| Depot CI | Download the manual workflow to `.depot/workflows/maestro-checks.yml` in your project. Use the connected Depot organisation for the repository. The [Depot field guide](https://github.com/loftwah/depot-educator-lab/pull/45) covers setup and trial evidence. |
| Off | Skip optional iteration checks. Report them as skipped. The guarded release retains its mandatory checks. |
| Existing runner | Call your own repository check from the configured host. Existing profiles such as Jenkins keep their saved runner. |

The hosted examples run `pnpm check` with read-only source permissions. They
require `.node-version`, a pinned pnpm version in `package.json`, a lockfile
and a repository-owned `check` script. Each has only a manual trigger and no
production credentials. Install only the file you intend to run. Existing
branch protection and provider permissions still apply. Compare runs on the
same source and keep the real provider result before calling a check passed.

## Commands

Run from the repository root:

```sh
# Default: read-only identity inspection and the required local checks.
node scripts/delivery-journey.mjs

# Machine-readable receipt, plus an optional saved receipt.
node scripts/delivery-journey.mjs --json --receipt output/delivery/local.json

# Local preview candidate: CLOUDFLARE_ENV=preview build and binding inspection.
node scripts/delivery-journey.mjs --candidate --receipt output/delivery/candidate.json

# Explicit authorised release of clean pushed main. This is the only mode that uploads.
node scripts/delivery-journey.mjs --release --receipt output/delivery/release.json

# Independent live check of the current clean pushed main.
node scripts/delivery-journey.mjs --verify --receipt output/delivery/verify.json
```

`--local` is the default and is explicit if a caller wants it. Select only one mode. `--receipt PATH` writes the receipt after printing it; `output/` is ignored by Git.

## What each step does

| Step | Command | Boundary |
| --- | --- | --- |
| Local checks | `pnpm check` | On-demand source, type and lint checks. No upload. |
| Focused iteration | `pnpm check:fast -- tests/<area>.test.mjs` | Runs only the named tests. |
| Preview candidate | `CLOUDFLARE_ENV=preview pnpm build` | Build-time environment selection. No upload. |
| Review | read the printed or saved receipt | The candidate digest, source commit, target, bindings and next action are explicit. |
| Authorised release | `pnpm deploy` | Runs the dependency audit and production build before remote migrations and upload. Explicit `--release` only. |
| Independent result | `scripts/verify-live.mjs` | Re-reads `/build.json` and every mounted `/APP/build.json` inside deploy, or on its own via `--verify`. |

The candidate is a separate stage for preview work; release does not rebuild it or claim its evidence. Run the candidate and relevant isolated integration or browser checks when the change needs them, including changes to preview bindings or behaviour; a local candidate alone does not establish those checks. `pnpm deploy` rechecks clean pushed `main`, runs the dependency audit and production build, validates the generated target and packages, and rechecks remote main before migrations and upload. A preview artefact is never uploaded by the production command.

### Measured local cost

On a 14-core macOS host with Node 22.23.4 and a warm pnpm store, 8 November 2026: `pnpm test` 30.4s for the same 575 tests that took 90.8s at the former two-worker setting; `pnpm check` 66.3s (types/generated source 25.2s, lint 4.6s, format 1.1s, tests 33.4s); `pnpm check:fast -- tests/check-fast.test.mjs tests/emdash-key-deploy-gate.test.mjs` 38.8s; `pnpm deploy` 139.3s by its own elapsed clock (142.4s wall including startup), covering the full check, production build, remote migrations, upload and live gates. The suite used Node's default concurrency (`availableParallelism - 1`), so smaller hosts run fewer files at once. The earlier 25 October measurement was `pnpm check` 103.8s, `pnpm build` 12.2s and `pnpm check:fast` 21.9s with two test workers. The current release path runs one production build and prints each measured stage.

## Preview isolation

A Version URL is not a sandbox. It can serve code that still reaches production bindings. This journey therefore treats the **local candidate build** as the safe preview step and refuses a candidate whose generated Worker does not prove isolation.

The build maps `CLOUDFLARE_ENV=preview` to `cf build --mode preview`. The checker requires all of the following in `wrangler.jsonc` and in the Cloudflare build output under `.cloudflare/output/v1/`:

- the preview Worker name is not the production Worker name;
- `PUBLIC_ORIGIN` is distinct from production;
- D1, R2 and KV bindings each point at a distinct preview resource, never a production ID or bucket;
- no app service bindings, routes or cron triggers;
- no Queue producer/consumer or Workflow binding, in either the authored preview or generated candidate; these background paths have no qualified isolation in this journey;
- the generated Worker name matches `env.preview`, which proves `CLOUDFLARE_ENV=preview` was selected at build time rather than only at deploy time.

The candidate receipt records the generated configuration digest and `uploaded: false`. It leaves `.cloudflare/output/v1/` containing the preview build; the release step rebuilds production before upload.

Wrangler may warn that top-level service or rate-limit bindings are not inherited by `env.preview`. That warning is expected here: isolation means the preview must not receive those production bindings, and the checker refuses any preview service binding.

A separately deployed preview is still an operator decision. If one is created, it must use the preview D1/R2/KV above and must have no production service bindings. It is not implied by this local candidate and is not claimed as verified here.

## Receipt

Every mode emits the same bounded schema. A successful release looks like this in shape:

```json
{
  "schema": "app-composer.delivery-receipt/1",
  "mode": "release",
  "state": "passed",
  "runner": {
    "kind": "jenkins",
    "local": false,
    "runId": "http://localhost:8080/job/composer-delivery/1/",
    "runUrl": "http://localhost:8080/job/composer-delivery/1/",
    "source": "flag"
  },
  "source": {
    "repository": "loftwah/app-composer",
    "branch": "main",
    "commit": "<40-character SHA>",
    "originCommit": "<40-character SHA>",
    "dirty": false,
    "pushed": true,
    "releaseEligible": true
  },
  "target": {
    "worker": "app-composer",
    "account": "<account ID>",
    "environment": "production",
    "origin": "https://composer.loftwah.com",
    "composition": {"id": "<lock digest>", "apps": [{"id": "guestbook", "commit": "<SHA>"}]},
    "preview": {"worker": "app-composer-preview", "isolated": true, "services": 0}
  },
  "steps": ["local checks or delegated release steps with durations"],
  "artefact": {"path": "dist", "files": 1294, "bytes": 60087731, "digest": "sha256:<build digest>"},
  "candidate": null,
  "release": {"attempted": true, "performed": true, "command": "pnpm deploy", "commit": "<SHA>"},
  "verification": {"performed": true, "independent": true, "origin": "https://composer.loftwah.com"},
  "approval": {
    "mode": "explicit-flag",
    "flag": "--release",
    "sourceCommit": "<SHA>",
    "candidateDigest": "sha256:<candidate config digest>",
    "binding": {
      "receiptDigest": "sha256:<digest of the candidate receipt file>",
      "sourceCommit": "<SHA>",
      "candidateDigest": "sha256:<candidate config digest>",
      "artefactDigest": "sha256:<candidate build digest>",
      "target": {"worker": "app-composer", "account": "<account ID>", "environment": "production", "origin": "https://composer.loftwah.com", "composition": "<lock digest>"},
      "preview": {"worker": "app-composer-preview", "origin": "https://preview.example"}
    }
  },
  "credentials": {"recorded": false, "required": true, "source": "operator-environment", "note": "..."},
  "nextAction": "Record this receipt in #11 ..."
}
```

The receipt contains no tokens, private keys or command output. It records the exact source commit, target account, Worker, environment, origin, composition pins, runner identity, build-artefact digest and step outcomes. A refusal or failure still produces a receipt with a bounded `error.code` and `error.message`.

### Runner identity

`--runner`, `--run-id` and `--run-url` record which runner actually executed the
journey. When they are omitted, a known CI environment is detected
(`JENKINS_URL`/`BUILD_NUMBER`, `GITLAB_CI`, `BUILDKITE`, `TF_BUILD`,
`CIRCLECI`, `CODEBUILD_BUILD_ID`) and the run is otherwise `local`. A recorded
runner is evidence of provenance only: it grants no approval and does not
change which steps run. `--run-url` is stored, never fetched.

### Artefact identity

`artefact` is a deterministic SHA-256 over the sorted `.cloudflare/output/v1/` file list and
each file's own digest, with the file count and byte size. A candidate records
the same object under `candidate.artefact`. Symlinks are refused so a digest
can never cover a file outside the workspace. Changing any built file changes
the digest; rebuilding the same source with the same inputs reproduces it.

## Delivery runs in EmDash

The owner-only **Delivery runs** admin page (`/delivery`) records a bounded
receipt from the local journey or an existing runner and lists the newest 20.
For a release receipt it re-reads the live `/build.json` in the owner's browser
and reports whether the live commit matches the recorded release. A recorded
receipt is never approval, and the page never deploys or changes a target.

Paste the receipt JSON or open the file the journey wrote:

```sh
node scripts/delivery-journey.mjs --candidate --receipt output/delivery/candidate.json
```

The page is not public and is not linked from the public site. A recorded
production release receipt that failed, or that performed an upload without an
independent live read, also appears as one administrator-only **Release
receipts** item in the shared **Needs attention** view. Repeated attempts for
the same commit and environment become one item; recording the receipt is still
evidence, not approval.

## Actual local run

Recorded 24 October 2026 on `lane-h-delivery-20261024` at commit `4b2165d2532c2fcb16ecbda8a09089fa8f3c0d9a`, using the optional runner:

```sh
examples/local-delivery-runner.sh --candidate
```

The full check/build stream stays in the ignored `output/delivery/candidate-run.log`. Its journey summary was:

```text
App Composer delivery journey — candidate
Source: lane-h-delivery-20261024 @ 4b2165d2532c (pushed to origin/lane-h-delivery-20261024)
Target: app-composer · account 1003dc1d93af0ebea56b2f1252f89627 · production · https://composer.loftwah.com
Preview: app-composer-preview · D1/R2/KV distinct · 0 services · 0 routes
PASS Required local checks: pnpm check (179.5s)
PASS Safe preview candidate build: pnpm build (15.3s)
Candidate: app-composer-preview · sha256:89dd64455ea92cf5d2609101a3fb57d5e70bdc8cd9aa0392af386dcaa63259b5 · uploaded: no
State: passed
Receipt: output/delivery/candidate.json
Next: A candidate from a branch is not release approval. Merge the exact commit to clean pushed main before --release.
```

The actual `pnpm check` inside that run reported Astro/TypeScript `0 errors`, `0 warnings`, `54 hints` across 533 files; the scoped lint and 33-file format checks passed; `961` tests ran with `959` passing and `2` skipped. The preview build's publication guard inspected 1189 files and 125 archive members.

The release gate refused the same branch without running a command or uploading anything:

```sh
node scripts/delivery-journey.mjs --release --receipt output/delivery/release-refused.json
```

```text
State: refused
Reason: wrong-branch — Production release requires clean pushed main. Current branch is lane-h-delivery-20261024.
Next: No upload occurred. Fix the reported source or target problem, then rerun from clean pushed main.
```

No production release or live verification was performed from this branch. The draft PR links [#319](https://github.com/loftwah/app-composer/issues/319); #11 remains the canonical index for an actual authorised deployment receipt.

## Authorisation and failure

`--release` is the explicit approval. A receipt cannot authorise a release, and an old candidate cannot approve a changed commit. Release rechecks clean pushed `main` and delegates to `scripts/deploy.mjs`; use `--candidate` separately when preview evidence is needed. The deploy script then rechecks its own guards before upload.

- Dirty, detached, wrongly branched or unpushed source is refused before any release command runs.
- An ambient `CLOUDFLARE_ENV` is refused for release; preview selection belongs only to the candidate build.
- A failed build is reported as failed. Nothing is uploaded.
- A failed or ambiguous release is not retried automatically. Inspect the actual Worker version and live source first.
- The journey does not roll back, create cloud resources, approve content or replace owner authentication.
- Local checks and a local candidate do not prove production. Only the independent live result, recorded in #11, can support a release claim.

### Binding a release to a candidate

`--release` may be given one passed candidate receipt:

```sh
node scripts/delivery-journey.mjs --candidate --receipt output/delivery/candidate.json
node scripts/delivery-journey.mjs --release --candidate-receipt output/delivery/candidate.json --receipt output/delivery/release.json
```

The candidate file is read as a bounded regular file, never executed and never fetched. Its schema, mode, passed state, built candidate, no-upload flag, source commit and complete target identity are validated. The release then requires the **same** source commit, Worker, account, environment, origin, composition lock and preview Worker/origin. Any difference refuses the release with a specific code (`candidate-commit-mismatch`, `candidate-target-mismatch`, `candidate-composition-mismatch`, `candidate-preview-mismatch`, `candidate-receipt-state`, …) before `pnpm deploy` runs. The receipt records the candidate receipt digest and the exact bound facts under `approval.binding`.

Keep the reviewed preview output in `.cloudflare/output/v1/` until the release starts. With `--candidate-receipt`, the journey checks isolation again and compares the configuration and full directory digests against the receipt before invoking deploy. If the output is missing or changed, build a new candidate and review it again. An external runner must preserve both the receipt and the reviewed preview directory. The guarded deploy builds production separately. This check alone cannot establish who approved the receipt or prove that the production bytes match the preview.

A release without `--candidate-receipt` still runs under the explicit `--release` flag, but its receipt states `approval.binding: null`. It makes no claim that a candidate was reviewed, and a candidate from another commit or target can never be presented as its approval.

### Credentials and external runners

The release step needs an authorised Cloudflare session or scoped API token in the environment where `pnpm deploy` actually runs. The journey never reads, prints, stores or forwards that credential; it records only `credentials: {recorded: false, required: true, source: "operator-environment"}`.

The local Jenkins fixture runs **candidates only**. It does not inject `CLOUDFLARE_API_TOKEN`, account credentials or `.env` into the container, and this repository does not provision a credential for it. A release from an existing external runner is an owner decision: the owner configures a scoped credential in that runner's own secret store, restricts who can trigger the job, and accepts that the journey will still require clean pushed `main`, the guarded deploy and an independent live read. Nothing in this repository puts a Cloudflare token into the Jenkins container.

## Optional external runner

[`examples/local-delivery-runner.sh`](../examples/local-delivery-runner.sh) is a plain one-shot POSIX shell wrapper. It runs one journey, writes `output/delivery/<mode>.json`, and exits with the journey status. It starts no daemon and creates no schedule.

```sh
examples/local-delivery-runner.sh --local
examples/local-delivery-runner.sh --candidate
examples/local-delivery-runner.sh --release
examples/local-delivery-runner.sh --verify
```

The authoritative gate is the `--release` flag inside the journey. An existing Jenkins, GitLab, Buildkite, Azure DevOps, CircleCI or CodeBuild job may call the wrapper instead of reimplementing the commands. That integration is optional and user-owned. Composer does not provision it, and none of these providers is required.

### Qualified local Jenkins fixture

Jenkins is the one external runner exercised against a real job, on the
operator's machine, with no hosted CI:

- [`examples/jenkins/Dockerfile`](../examples/jenkins/Dockerfile) builds a
  disposable Jenkins LTS image with Node 22 and the pinned pnpm. Nothing is
  published and no service is left running.
- [`examples/jenkins/Jenkinsfile`](../examples/jenkins/Jenkinsfile) checks out
  the repository, installs the pinned dependencies and runs
  `examples/local-delivery-runner.sh --candidate --runner jenkins --run-id
  "$BUILD_URL" --run-url "$BUILD_URL"`.
- `pnpm delivery:jenkins` (`scripts/jenkins-fixture.mjs`) starts one container
  against a temporary clone, triggers the job, and compares the Jenkins build
  URL/number with `runner.runId`, the clone commit with `source.commit`, the
  candidate configuration digest and build-artefact digest, the recorded
  check/build steps, and the no-upload flags. It writes bounded evidence under
  `output/evidence/` and removes the container, `JENKINS_HOME`, the clone and
  its temporary root afterwards.

The fixture proves the candidate contract only. It does not approve or perform a
release: a Jenkins run with `--release` would still need clean pushed `main`, the
guarded deploy, an independent live read and a credential the owner deliberately
supplies through that runner's own secret store. The fixture never receives one.

GitLab, Buildkite, Azure Pipelines, CircleCI and CodeBuild stay templates until
one is exercised the same way; the repository ships no generator for them.

The same commands are importable for an agent through `runDeliveryJourney()` in `scripts/delivery-journey.mjs`; the CLI is the supported human interface.

## Cloudflare CLI migration evidence, 20 December 2026

The Maestro Worker, generated content sites and Riverton lab now build with
`cf 1.1.0`. This is the App Composer result for [#2289](https://github.com/loftwah/app-composer/issues/2289)
in the [portfolio rollout](https://github.com/loftwah/app-composer/issues/2288).
Get Ready and the mounted Worker compiler retain their pinned Wrangler tooling.
The root `wrangler.jsonc` still supplies resource IDs, service pins and account
selection to the typed configuration, record queries and rollback checks.

### What the migration flagged

For each source below, the check used a fresh archive of its parent revision,
installed the locked dependencies and ran
`cf migrate --dry-run --wrangler-config wrangler.jsonc` in the project.
All three runs exited 1 with required follow-up work. Each proposed the same
three paths, `cloudflare.config.ts`, `package.json` and `pnpm-lock.yaml`.

| Migration | Follow-up and resolution |
| --- | --- |
| [Maestro](https://github.com/loftwah/app-composer/commit/91e0c3eb) | Both D1 migration directories needed manual handling. The release passes the reviewed production UUID and explicit `--dir migrations`. The build compares both modes’ D1 inventories. The environment notice maps to explicit mode selection. |
| [Content site](https://github.com/loftwah/app-composer/commit/c898dfb8) | Astro and Vite emit the client assets. A generated starter passed four tests, the type checks, build and prebuilt dry run with DB, MEDIA, SESSION and ASSETS. Its identifiers remain local placeholders. |
| [Riverton](https://github.com/loftwah/app-composer/commit/92a5d03a) | The [local recipe](self-use-club.md#exact-reproduction) passes the migration directory and keeps the same local persistence path. Both migrations, seed, 18 tests, build, dry run and the local health check passed. Wrangler remains the bundler. |

### Repeat the production and preview checks

At [d644b2ed](https://github.com/loftwah/app-composer/tree/d644b2ed), Node
26.14.0 and pnpm 12.25.1, the root type check and 121 focused tests passed.
The local `cf dev` server returned the expected source at `/build.json`.

```sh
pnpm install --frozen-lockfile
pnpm generate-types
node --test tests/{content-model,content-project,delivery-journey,delivery-runs,emdash-key-deploy-gate,verify-live,promotion-boundary,publication-secrets}.test.mjs
CLOUDFLARE_ENV=preview pnpm build
pnpm cf deploy --mode preview --prebuilt --dry-run --no-provision
pnpm build
pnpm cf deploy --mode production --prebuilt --dry-run --no-provision
```

Both builds passed the publication scan and the [manifest comparison](../scripts/cf-output.mjs).
Both dry runs read 3,890 assets. Preview had its own D1, KV and R2, with no
production services, domains or cron. Production included all five service
bindings, including the Guestbook member entry point. The comparison checks
secret declarations without reading their values.

The guarded release of [f8ed08ff](https://github.com/loftwah/app-composer/commit/f8ed08ff)
verified Worker version `f2ed01db-577d-4595-ae15-574296485f77` in 81.5 seconds.
A later [release receipt](https://github.com/loftwah/app-composer/issues/2403)
records the 85.4-second guard and the separate edit-to-live overrun. Independent
readback matched `736c3b0c` and both mounted app pins before the next release.

The rollback tests exercised accepted and refused requests against fixtures.
A separate `cf workers deployments create --dry-run` produced the expected
single-version deployment request for that earlier Worker. No live rollback
ran. For an actual recovery use the [guarded operator path](operator-reference.md)
with a reviewed compatible lock and version. The Worker change leaves data in place.
