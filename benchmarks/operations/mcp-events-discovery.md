# Keep operation alerts in the workflow inbox

[Experiment #1057](https://github.com/loftwah/app-composer/issues/1057) · 20 December 2026 · **Defer**

Maestro can show an operation that needs attention. Neither of its HTTP MCP servers currently offers a subscription for that change. Keep the existing workflow and let the owner choose when to ask an agent to investigate. A tool listing change tells a client about the tools available to it. It says nothing about a failed operation.

## Discovery trial

At [b04484c5](https://github.com/loftwah/app-composer/tree/b04484c5d8f84823915e74f4ea3a5bc039bcb73a), start the local Astro development Worker with the default owner boundary and run these checks from the repository root. Substitute its port if needed. The probe only accepts a loopback port. It sends four requests without credentials and refuses redirects.

```sh
node benchmarks/operations/mcp-events-discovery.mjs 4788
node --test tests/workflow-lead.test.mjs tests/agent-proposals.test.mjs tests/agent-grants.test.mjs
```

| Surface | initialize 2025-11-25 | server/discover 2026-07-28 |
| --- | --- | --- |
| [Signal Room](../../src/pages/api/signal-room/mcp.ts) | HTTP 200, tools only | HTTP 200, tools only, even with the client extension declared |
| EmDash at `/_emdash/api/mcp` | HTTP 403 before discovery | HTTP 403 before discovery |

Signal Room uses MCP server 2.4.0. Its public tools have no subscription principal. The project also pins client 2.4.0. The local EmDash 1.7.0 installation uses SDK 1.32.1. The 403 records the local Access boundary only. Separate inspection of its `src/astro/routes/api/mcp.ts` and `src/mcp/server.ts` found a fresh stateless transport, an authenticated user and plugin tools, with no Events registration. No owner session was used. [Get Ready](../../scripts/get-ready-mcp.mjs) and the [local proposal service](../../docs/agent-connect.md) speak stdio. The remote proposal tools require their own grants.

## The two contracts

[SEP-3415 overview](https://modelcontextprotocol.io/extensions/events/overview) and the [pinned beta specification](https://github.com/modelcontextprotocol/ext-events/blob/537c03d0815f422ce2b347651185164d53abbd32/specification/beta/events/events.mdx) supersede the early sketch for this test. The [ChatGPT integration guide](https://developers.openai.com/plugins/build/mcp-events) describes a draft profile. Check each dialect against the selected client before enabling it.

| Stage | What would have to work |
| --- | --- |
| Negotiate | Beta advertises `capabilities.extensions["io.modelcontextprotocol/events"]` during discovery. The ChatGPT examples use `capabilities.events` on initialization or discovery. Neither key appeared. The beta guidance says to stop here. |
| List | An authorised `events/list` would return stable names, filter and payload schemas and delivery modes. ChatGPT accepts webhooks only. Poll, push and the gap and termination controls cannot substitute for that delivery. |
| Subscribe | Bind workspace, app and environment to the principal. The beta derives identity from principal, URL, name and arguments. Repeat `events/subscribe` with the client secret and saved cursor before the granted refresh deadline. Test rotation, restart, revocation and `events/unsubscribe`. |
| Deliver | Allow only a trusted HTTPS receiver. Require a signed verification challenge and echo, enforce destination checks on every attempt and reject redirects. Verify Standard Webhooks signatures, timestamp and subscription ID. Deduplicate the event ID, limit retries and reconcile gaps against the source. A receipt grants no read or action rights. |

## Control and retest

The [existing workflow](../../src/lib/workflows.ts) rechecks membership, recipe, target and source revision before storing the run under a versioned event ID. The [lead selection](../../src/lib/workflow-lead.ts) lets the owner see what needs attention. All 45 workflow lead, grant and proposal tests passed. This is evidence for the control's selection and authorisation logic. It does not measure delivery.

The discovery stop avoided a second credential lifecycle, callback service and durable retry path without a compatible endpoint. No subscription, queue delivery, ChatGPT wakeup, model token use or incremental inference charge occurred. Delivery rate, latency, CPU, hosting cost and operator time remain unmeasured. We did not exercise signatures, live incidents or cross-tenant delivery. No changes to the Worker or EmDash.

Reopen when an authenticated endpoint and a chosen client agree on the capability and webhook contract. Start with one isolated Guestbook transition. Require a verified receiver, adversarial lifecycle tests, bounded retries, visible failure and revocation, plus a timed comparison against the same inbox task before offering a trigger in #289. Leave the proposal and action checks in #597 independent.
