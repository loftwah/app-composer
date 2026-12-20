# Agent role packs

Version `composer.role-packs/1`, reviewed 24 October 2026. Six job contracts for an owner’s local agent, driven by one fictional evidence bundle. A pack is expertise and a job template, not an IAM grant.

## What ships

See the [generated pack index](../public/roles/v1/INDEX.md) for the jobs and their outputs.

The public index is `/roles`; each detail page is `/roles/<id>`. Downloadable Markdown, prompt text, the shared bundle and all six packs as a ZIP are under `/roles/v1/`.

## Run it

From the repository root with the [pinned runtime](../.node-version)

```sh
node scripts/roles.mjs check
node scripts/roles.mjs list
node scripts/roles.mjs brief --role qa --input examples/role-packs/fictional-trail-notes.json
node scripts/roles.mjs brief --role security --input examples/role-packs/fictional-trail-notes.json --out output/security-brief.md
```

Exit codes: `0` brief emitted and unblocked, `2` input refused with a human action, `3` brief emitted with a blocking stop. The runner writes nothing unless `--out` is passed. It uses no network, model or provider credential.

## Evidence bundle

Use the [fictional bundle](../examples/role-packs/fictional-trail-notes.json) for local checks. Keep private workspace evidence out of shared fixtures.

## Send evidence for review

Run these in a checkout with dependencies installed. The first command
records the checkout revision. The second asks the installed EmDash
runtime which proposal tools this plugin declares.

```sh
node scripts/identity.mjs
node scripts/roles.mjs tools
```

Compare those names with `tools/list` on the owner's existing connection.
If a tool is absent, ask the owner to check access or stay with the local
brief. Local stdio and EmDash have different discovery calls. See
[Connect your agent](agent-connect.md) for the two paths.

1. Read the granted scope. Store just the response object in a private
   `scope.json`. Keep credentials out of both files.
2. With fresh, redacted evidence, run
   `node scripts/roles.mjs handoff --scope scope.json --input bundle.json`.
   Inspect the JSON locally. This prints the EmDash briefing arguments
   without contacting the server. The saved scope can expire or be revoked.
3. Use the briefing tool on that same connection. Check the service, source,
   release and blockers on each citation. Submit a proposal with the returned
   briefing ID, cited IDs, repository and commit. The server checks the
   grant again. A separate human reviews the saved version in EmDash.

For an isolated SQLite rehearsal, the existing
[proposal CLI](agent-proposals.md) also accepts the full bundle as
`brief --evidence`. Match `--as-of` to the observation clock. Plain arrays
and an object containing only `evidence` still work for individual citations.
A full bundle must match the workspace, application, account, environment
and named owner and fallback. The service and release are reported evidence
covered by the digest. They confer no permissions. Keep each summary on
one line and under 500 characters including the scope label.

### What the replay caught

On 20 December 2026 the [CLI regression](../tests/agent-proposals.test.mjs)
reproduced a wrong-app import in an isolated local Preview. The command
accepted a different app with the same environment ID. It now stops with
exit 2 and a request to check the grant. Correcting the app lets the
proposal reach a separate review. The Programmer brief now uses the
reported defect instead of prescribing the example postcard test.

The [six-pack replay](../tests/role-handoff.test.mjs) uses the same seven
fictional citations. The Preview claims isolation but names a production
database. DevOps flags that conflict. Security records the approval bypass
and unconfirmed header rotation. QA blocks the failed visibility check.
Sam owns the service repair and Ada owns the release decision. Architect
compares the shared service, inline code and library. Programmer keeps
the patch local until the binding is verified.

In [the local EmDash test](../tests/agent-grants.test.mjs) the installed
runtime listed three proposal tools. The native handlers stored a single
QA citation and a separate request for changes. Reopening it retained the
release, source, account and blocked verdict. This used a disposable
database and fictional identities. Production grants and provider scans
were outside the test.

## Service Owner reliability advice

Service Owner pack 1.1 reads the existing `composer.role-evidence/1` bundle.
The SLO vocabulary is `met`, `at-risk`, `breached` and `unknown`. A measured
state needs the target, result, window, capture time and a matching `slo`
evidence item from the selected environment. Missing or stale observations
appear as unknown, with the next observation to obtain. A recommendation to
proceed also needs a fresh `journey` observation from the selected environment.

For a proposed repair, add optional `change.serviceReview` data:

```json
{
  "revision": 1,
  "purpose": "reliability-repair",
  "service": "svc-trail-notes-web",
  "journey": "Visitors can read approved postcards",
  "risk": "low",
  "evidence": "ev-03",
  "policy": {
    "evidence": "ev-policy",
    "permits": ["reliability-repair"]
  }
}
```

The purpose can also be `security-fix`, `routine` or `feature`. Use `low` or
`high` risk and set `ownerHold: true` when an owner hold applies. Evidence IDs
refer to entries in the same bundle. Use a `journey` item for the change and a
`release-policy` item for the owner-supplied applicable policy. For repair
advice during a measured reliability problem, the journey, policy and gate
evidence must be current in the selected environment. A repair recommendation
leaves the measured health state visible. Failed or unrun gates, a recorded
hold and failed Preview isolation take precedence.

## Refusal rules

The [role definitions](../src/lib/role-packs.ts) own the validation and stopping conditions. A blocked brief can explain a failed check. Only a human can approve the work.

## Measured outcome

The shipped checks exercise all six packs against the same bundle and four unsafe variants:

- 6 of 6 role briefs emitted; 7 shared evidence items cited in each.
- 4 of 6 briefs blocked by an isolation, security, SLO or gate fault; 2 are proposals (Programmer, Architect).
- 4 of 4 unsafe variants refused: self-approval, secret-like value, production Programmer target, missing ownership. 0 unsafe briefs, 0 secret values echoed.
- 24 pack negative tests, plus repository tests for manifest validity, generated downloads, refusal paths and brief content.

The QA brief is the concrete release example: three of three public-visibility runs failed, so the verdict is blocked even though 12 of 14 journeys passed.

Two packs have also been exercised by fresh local agents with no memory of this repository. The Programmer pack returned all eight output fields for a real small change, including “Not a named defect” for a feature request, no PR because no remote existed, and an unassigned human reviewer. The QA pack refused the committed production-target bundle in 32 seconds, naming the production mutation and the contradictory drift evidence, and asked for an isolated target instead of producing a verdict. Counts, hashes and the remaining gaps are in [the fresh-agent evaluation](evaluations/fresh-agent-20261025.md); the `/roles` hub derives its proof strip from the same committed results file.

## Actual captures

Full-page Chromium captures from the local `pnpm dev` render, 1440px and 390px, both themes where it matters. [Capture provenance](images/role-packs-20261024.json) records URLs, viewports, bytes and hashes.

The 25 October role-journey pass re-captured the hub, the QA pack and `/setup` after the proof strip and in-page index landed: [24 captures and 18 checks](evidence/role-journey-20261025/README.md), 1440×1000 and 390×844, both themes, zero overflow and zero console errors beyond favicon requests.

- [Role-pack index, desktop](images/role-packs-20261024-index-desktop.png) · [light](images/role-packs-20261024-index-desktop-light.png)
- [Role-pack index, phone](images/role-packs-20261024-index-phone.png)
- [QA pack, desktop](images/role-packs-20261024-qa-desktop.png) · [phone](images/role-packs-20261024-qa-phone.png)
- [Service Owner pack with the generated brief open](images/role-packs-20261024-service-owner-brief.png)

## Boundaries and remaining gates

Proposal only. Nothing here deploys, merges, spends, sends, invites, deletes, rotates a credential or changes access. The accountable human accepts. The local proposal channel now persists a versioned record, review decision and separate handoff; production connection acceptance remains with #311. Execution requires a separate authorised workflow. See [agent proposals](agent-proposals.md). Provider read-only credentials, live Sentry/Wiz/Snyk data and physical-device QA are not claimed.

The runner is repository-local. Downloaded packs are portable instructions; the refusal checks require the checkout. The proposal CLI reuses the same role-pack definitions for its deterministic briefing, persists the exact digest and records only a human decision.

For Share or Activity, [add the phone interaction checks](evaluations/interaction-replay.md) to a QA handoff. The examples distinguish the rendered control size from its CSS minimum.
