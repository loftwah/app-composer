# Where does a reply about a missing title go?

A draft loses its title. The owner replies to a release email and asks for an immediate publication. The reviewer needs the report. Publishing still requires a separate decision.

Run the fictional exchange from the repository root on Node 26.14.0 with the locked dependencies installed.

```sh
node benchmarks/runner.mjs --suite EMAIL-COMMS-01
node --test tests/owner-feedback.test.mjs tests/resend-delivery.test.mjs tests/enquiry-reply.test.mjs tests/inbox-journey.test.mjs
```

## Reuse the handoff

1. Keep the owner, provider message ID, original Message-ID, delivery receipt, thread ID and expected revision together. Use an authenticated provider read. A display name or a quoted header alone cannot establish authorship.
2. Match one recipient, the configured reply address, sender authentication and the exact parent message. Put forwards, attachments, loops and uncertain matches aside for review. Retain the original with the mail provider.
3. Give the scoped reviewer the matching delivery thread. Record the plain text as a finding using the incoming provider ID for repeat delivery. The fictional reviewer recommends reopening the draft and comparing its title with the editor. An offline reviewer leaves the work pending. The owner can continue from the private delivery link.
4. Read the same thread back. Expect three events including the original report, one finding and one recommendation. The incident stays open. A stale revision needs a fresh read. A revoked grant ends the handoff.

[The replay](replay.mjs) uses Composer's SQLite schema, owner read, scoped observer and Resend transport with a fake network function. It uses an in-memory model for bounce, suppression and provider switching. Those checks describe the proposed policy. They don't establish a live failover route. On 100 local runs, median and 95th percentile times were 0.016 and 0.030 ms for the routing cases, 0.012 and 0.046 ms for simulated dispatch checks, and 0.74 and 1.02 ms for a complete SQLite handoff including setup. Provider spend was zero. Live cost, delivery time and inbox placement are unknown.

## Provider decision

Keep the existing [Resend delivery path](../../scripts/delivery-owner-mail.mjs) and exact private feedback link. The [previous delivery](https://github.com/loftwah/app-composer/issues/1498) verified Reply-To and a fictional inbound message separately. A DNS read on 23 December 2026 still showed Google MX records for the apex. Gmail can confirm receipt with permission. Keep mail hosting and recipient preferences unchanged.

[Cloudflare Email Service](https://developers.cloudflare.com/email-service/platform/changelog/) offers testing with verified recipients and requires Workers Paid for arbitrary destinations. Account readiness and production volume are unknown. Compare actual volume with [Resend pricing](https://resend.com/pricing) before any provider change. Do not switch providers to retry an uncertain send. Reconcile the original operation and carry suppressions forward.

No exact send or owner reply was authorised for this run. Automatic Inbox import and an external MCP round trip remain unverified. The replay opens no mailbox, uses no live token and changes no decision. To return to the existing workflow, use the private link on the delivery. No DNS or account rollback is needed.

## Inspect the optional deliverability reference

Use a spare checkout. Keep the entire tree together with its MIT licence and attribution. Only the email-mode router is an entry point. The inspector reads committed files and never installs a skill. Use the pinned tree for review, never an unreviewed update.

```sh
git clone https://github.com/badass-courses/email-skills.git /tmp/composer-email-skills
git -C /tmp/composer-email-skills checkout --detach 672477a8844058093ec837864b1724f0d1fef4e0
node benchmarks/email/inspect.mjs /tmp/composer-email-skills
```

The reviewed [inventory](../inventory/email-skills.json) covers 79 routing fixtures. In an isolated checkout with Node 24.21.0, npm run check, npm run lint and npm test passed. Lint covered 17 skills and the test run passed 165 cases. The DNS script has an explicit network path. Leave it off for offline work. Consult the router for deliverability questions. Routine feedback needs no extra provider or skill. These results measure fixture coverage. They cannot tell us whether a model writes better replies with the skill enabled.
