# Agent proposals

Reviewed 2026/10/25 (Australia/Melbourne). This is the local-first proposal
channel for [#311](https://github.com/loftwah/app-composer/issues/311), using
the six role packs from [#315](https://github.com/loftwah/app-composer/issues/315)
and the ownership record scope from [#314](https://github.com/loftwah/app-composer/issues/314).
Trusted team provisioning from [#219](https://github.com/loftwah/app-composer/issues/219)
is limited here to issuing a scoped, proposal-only grant.

A proposal is a reviewable record. It is not an approval, a deployment
instruction or an access grant. Accepting a digest executes nothing. The
separate handoff artifact is for the existing authorised release or delivery
flow.

## What is supported

| Capability                                                     | Local slice                                                             | Connected production                                                           |
| -------------------------------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Owner issues a scoped grant                                    | Native owner route and page, or `node scripts/agent-proposal.mjs grant` | Owner-only EmDash route deployed with migration `0018`; live receipt in #11      |
| Deterministic briefing                                         | Yes. Stored in `creator_agent_briefings`, digest over the exact content | Available to the granted local endpoint; no hosted briefing service             |
| Agent submits a proposal                                       | Local CLI, scoped MCP endpoint, or EmDash MCP tools. Repo + commit or local path + content hash | EmDash MCP tools implemented; driven over MCP locally, not against a deployed EmDash |
| Accept / request changes / reject                              | CLI and native EmDash admin page                                        | Native page deployed; exact production interaction receipt in #11              |
| Approval digest                                                | SHA-256 over canonical scope, source, evidence, risk and change         | Same contract                                                                  |
| Separate handoff artifact                                      | Yes, `prepared` and `not-performed`                                     | The artifact can inform an existing release, but no execution adapter is added |
| Production proposals                                           | Refused                                                                 | Not supported                                                                  |
| Hosted agent service                                           | None                                                                    | Not proposed by this slice                                                     |
| Deploy, merge, spend, invite, rotate credential, change access | Refused / not present                                                   | Outside this contract                                                          |

The local CLI is a lab tool. It asserts the agent and owner identities from
flags and verifies that the reviewer is the grant's named owner or fallback. It
is **not** connected authentication. Anyone who can run the CLI against the
database can assert an identity. The native route uses the EmDash session and
workspace membership; that is the stronger path, but it is still a local/preview
slice until an owner deployment and Access admission are independently verified.

## The workflow

1. **Owner issues a grant.** The grant names one workspace, app, environment,
   role pack and agent. It names an accountable owner and a different fallback.
   Its only mode is `proposal-only`, and it expires. Production scope is refused.
2. **Brief.** `brief` assembles the role pack's inputs, required evidence,
   output schema, stop rules and prohibited actions with the permitted evidence
   for that environment. The briefing is stored once and reused by digest.
   It is read-only for the agent.
3. **Submit.** The agent returns a bounded diff or 1–20 structured actions,
   cites only evidence permitted by that briefing, states a risk and names its
   source. The CLI computes a local source content hash or records a repo commit.
   Submission is one atomic write. A partial intent is not a proposal.
4. **Review.** A human accepts, requests changes or rejects. The decision names
   the reviewer, reason and exact digest. The proposer cannot review its own
   proposal. An agent identity cannot review at all. Only the workspace owner
   can accept through the native route; editors can request changes or reject.
5. **Revise.** Request changes allows a new version. The version increments and
   the previous digest stops being current. Rejected and accepted proposals are
   terminal; open a new briefing for another attempt.
6. **Accept.** Acceptance stores the exact accepted digest, source identity and
   reviewer. It creates no handoff and performs no execution.
7. **Verify.** Recompute the digest from stored content, compare the accepted
   digest, recheck the source and grant, and report every check.
8. **Handoff.** The owner may prepare a separate artifact for the existing
   release flow. The artifact records `execution: not-performed` and grants no
   deploy, merge, spend, credential or access authority.

## Commands

```sh
# Owner: issue a proposal-only grant for one fictional app and environment.
node scripts/agent-proposal.mjs grant \
  --db output/agent-proposals-20261025/proposals.sqlite \
  --workspace ws-fiction-trail --workspace-name "Fictional Trail Notes" \
  --app trail-notes --environment env-preview-qa --environment-kind preview \
  --account fiction-composer-preview --role programmer \
  --agent-id agent:opencode/lane-b --agent-name "OpenCode Lane B" \
  --owner-id fictional-owner-0001 --owner-name "Ada Nguyen" \
  --fallback-id fictional-owner-0002 --fallback-name "Sam Okafor" \
  --issued-by "Ada Nguyen" --expires-at 2026-10-27T00:00:00Z \
  --confirm-owner --now 2026-10-25T00:30:00Z --json

# Deterministic, read-only briefing for the agent.
node scripts/agent-proposal.mjs brief --db <db> --grant <grant> \
  --evidence output/agent-proposals-20261025/evidence.json \
  --as-of 2026-10-25T01:00:00Z --out output/agent-proposals-20261025/brief.md

# Agent: submit v1 from a local path, or a repo + commit.
node scripts/agent-proposal.mjs submit --db <db> --grant <grant> \
  --briefing <briefing> --evidence ev-01,ev-02 \
  --source-path output/agent-proposals-20261025/source-v1.md --repo-root . \
  --change output/agent-proposals-20261025/change-v1.json \
  --risk medium --now 2026-10-25T01:10:00Z --json

# Agent: submit v2 against the same proposal after a change request.
node scripts/agent-proposal.mjs submit --db <db> --grant <grant> \
  --briefing <briefing> --proposal <proposal> --evidence ev-01,ev-02 \
  --source-path output/agent-proposals-20261025/source-v2.md --repo-root . \
  --change output/agent-proposals-20261025/change-v2.json \
  --risk medium --now 2026-10-25T01:30:00Z --json

# Human: review the exact digest.
node scripts/agent-proposal.mjs review --db <db> --proposal <proposal> \
  --decision request-changes --actor-id fictional-owner-0001 \
  --actor-name "Ada Nguyen" --actor-kind human \
  --reason "Add the regression test and state the 422 contract." \
  --expected-digest <digest> --now 2026-10-25T01:20:00Z --json

node scripts/agent-proposal.mjs review --db <db> --proposal <proposal> \
  --decision accept --actor-id fictional-owner-0001 \
  --actor-name "Ada Nguyen" --actor-kind human \
  --reason "Checked the exact digest and the isolated source." \
  --expected-digest <digest> --now 2026-10-25T01:40:00Z --json

# Read state later without reconstructing a conversation.
node scripts/agent-proposal.mjs list --db <db> --workspace ws-fiction-trail
node scripts/agent-proposal.mjs show --db <db> --proposal <proposal>
node scripts/agent-proposal.mjs verify --db <db> --proposal <proposal> --repo-root .

# Separate handoff for the existing release flow. No execution.
node scripts/agent-proposal.mjs handoff --db <db> --proposal <proposal> \
  --actor-id fictional-owner-0001 --actor-name "Ada Nguyen" \
  --expected-digest <digest> --repo-root . \
  --now 2026-10-25T01:50:00Z --json
```

A repo source may also be submitted with `--source-repo <name-or-url>
--source-commit <sha>` and, when a checkout is available, `--checkout <path>`.
The CLI verifies a supplied checkout contains the commit. A repo + commit without
a checkout is treated as a declared immutable pin; the local CLI cannot prove the
commit exists without one. Local paths are the fully rechecked case.

`--now` is a local evidence clock for reproducible transcripts. It is not
accepted by the native route and does not grant authority.

`execute`, `deploy`, `approve` and `merge` are refused commands. The CLI has no
execution path.

## Digest and source rules

Review the exact source and proposed change. Request a revision if either
has moved. The [contract](../src/lib/agent-proposal-contract.ts) defines the
digest inputs. The [store](../src/lib/agent-proposals.ts) checks the grant,
reviewer, version and source freshness.

## Review rules

Run `pnpm test:agents` for [review and refusal cases](../tests/agent-proposals.test.mjs).
An accepted digest still needs a separate authorised handoff.

## Native admin page

The EmDash plugin `composer-stacks` adds **Agent proposals** at
`/_emdash/admin/plugins/composer-stacks/proposals`. It follows the existing
Orders page structure and CSS variables:

- list with state, role pack, app, environment, risk and version;
- detail with scope, grant state, owner/fallback, source identity, digest,
  briefing, evidence, proposed change, review history and next action;
- reason field with Accept, Request changes and Reject;
- accepted digest and a separate **Prepare handoff** action;
- handoff artifact with an explicit `execution: not-performed` statement.

The layout is single-column at 390px, uses native buttons, labels, select and
textarea controls, keeps a visible focus ring, and does not rely on pointer-only
interactions. The page reads from the same store module as the CLI; there is no
second approval implementation.

What the page does **not** do: create grants, submit proposals, execute a
handoff, deploy, merge, change access or contact a provider. Grant creation is a
local owner CLI action in this slice.

## Persistence

[Proposals](../migrations/0016_agent_proposals.sql) and
[grant connections](../migrations/0018_agent_grant_connections.sql) use forward-only migrations.
See [#11](https://github.com/loftwah/app-composer/issues/11) for production evidence.

## Negative cases

[Proposal tests](../tests/agent-proposals.test.mjs) cover stale sources,
self-approval, duplicate submissions, interrupted writes and sensitive data.
[Grant tests](../tests/agent-grants.test.mjs) exercise the connected endpoint.

## Ownership and provisioning boundary

A grant is the only thing an agent receives, and it is proposal-only. It names:

- the accountable owner and a different fallback, both human;
- the workspace, app, service environment and account;
- the role pack and agent identity;
- an expiry.

Missing ownership refuses the grant. An agent cannot be its own owner or
fallback. An agent identity cannot review. Acceptance requires the named owner
or fallback; handoff requires the owner. The native route additionally requires
a current EmDash creator session and workspace membership.

#219 resource provisioning and provider account permissions remain separate.
This slice does not create Cloudflare resources, change Access, rotate
credentials or infer production policy from an environment name. Environment
identity is explicit in every briefing, proposal, review and handoff.

#314's operational contract is represented by the required owner/fallback and
the explicit scope, but this is not a claim that every existing app already has
a complete ownership record. Provider drift, authenticated owner administration
and production provisioning stay open.

## Evidence

The local journey and its refusal transcript are in
[`docs/evidence/agent-proposals-20261025/transcript.md`](evidence/agent-proposals-20261025/transcript.md).
The deterministic briefing is in
[`brief.md`](evidence/agent-proposals-20261025/brief.md). The full local
artefacts (SQLite database and command responses) were kept under ignored
`output/agent-proposals-20261025/` during the run; only the bounded, redacted
transcript and briefing are committed.

## Remaining gaps

- The scoped local MCP endpoint works over the real protocol; a model-driven
  Codex turn remains blocked by the owner’s usage limit. No other client is
  claimed.
- The EmDash MCP tools are declared and tested against the installed package,
  but were not driven against a deployed EmDash instance.
- The native page is deployed. The owner workflow was exercised locally; a
  production grant/revocation and screen-reader interaction still need owner
  acceptance.
- Repo + commit without a local checkout is a declared pin, not a proven commit.
- No execution adapter exists. The handoff must be carried out by a human using
  the existing release or delivery flow.
- The connected owner workflow, the scoped agent credential and the two MCP
  interfaces are documented in [Connect your agent](agent-connect.md). A
  model-driven client turn is still blocked on this machine; the endpoint,
  proposal, review and revocation were exercised over the real MCP protocol.
- Production proposals are refused. Multi-workspace and multi-account
  provisioning beyond the explicit scope are #219/#310 work.
