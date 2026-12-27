# Keep the Get Ready check local

**Defer a hosted Scout installation.** A private Worker could check a public preview from a running workflow when the owner's browser is closed. This trial found no reason to collect and store screenshots for two layout checks. The [local trial](README.md) also caught a stale clipboard result with a focused keyboard test. A hosted passive page load cannot establish that result.

## What we could run on 20 December 2026

The only candidate was [Get Ready](https://composer.loftwah.com/ready/start-for-free). Run `node benchmarks/runner.mjs --suite SCOUT-04` to inspect the [recorded deployment facts](hosting.json) alongside [the local results](runs.json). Passing verifies the recorded comparison only.

| Route | Observed coverage | Time and usage |
| --- | --- | --- |
| Local CLI at [eeaaf83](https://github.com/acoyfellow/scout/tree/eeaaf83fa0e67071ff0d44478e78ac9ae57b23b2) | On 9a205f73, accessibility and layout reported zero findings. A separate warning about five hidden links cleared when More opened. | 3.11 s wall time, local Chrome. Ordinary public requests were not separately metered. |
| Public hosted service | [Health](https://scout.customer0.dev/health) returned 0.1.0 and schema 2. Its 23 listed layers describe a catalogue. We could not verify its deployment SHA. We withheld the URL because the [public scan route](https://github.com/acoyfellow/scout/blob/eeaaf83fa0e67071ff0d44478e78ac9ae57b23b2/worker/src/router.ts#L375-L525) can write a JPEG and report and serve them publicly. | Health GET only. No hosted scan time or score. |
| User-owned Worker | Unsupported on the inspected installation. The [only five service connections](../../../wrangler.jsonc) serve Guestbook and Showcase. Neither inspected deployment binds Scout or Browser Run. No restricted RPC call was available. | No scan Worker calls, Browser Run sessions, report reads or writes, Workers AI calls or new spend. |

The [Service Binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/) must target a Worker on the same account. A public hostname cannot substitute for that permission. Composer project access does not grant a deployment in the publisher’s account. A same-account installation would need a separately approved Worker, deployment permissions and a binding change. The upstream configuration targets the publisher’s own domain and bucket. Do not deploy it unchanged.

Even with a binding, the pinned [RPC options](https://github.com/acoyfellow/scout/blob/eeaaf83fa0e67071ff0d44478e78ac9ae57b23b2/worker/src/router.ts#L39-L45) cannot select just layout and accessibility. Disabling persistence still [captures a screenshot](https://github.com/acoyfellow/scout/blob/eeaaf83fa0e67071ff0d44478e78ac9ae57b23b2/worker/src/scanner.ts#L90-L196) and gathers console, coverage and request information. Redirects and other origins receive public URL checks. That is broader than this one approved page. URLs, query parameters, console text and pixels could identify a visitor or reveal unpublished work. No credentials, account pages, private targets or application headers belonged in this trial.

## Recheck a changed installation

Use the existing authorised Cloudflare project session. Check the target account first. Read the active deployment, then inspect each traffic-bearing version. Keep only binding names and counts. Keep full settings private.

```sh
pnpm exec cf workers deployments list --worker app-composer | jq '.deployments[0].versions'
pnpm exec cf workers versions get "$VERSION" --worker app-composer |
  jq '{id, services:[.bindings[]|select(.type=="service")|.name], browser:[.bindings[]|select(.type=="browser")]|length}'
curl -fsS https://composer.loftwah.com/build.json | jq .commit
```

Version `fb9bb5f5-2725-4f14-9713-a836342b374b` served 100% at inspection, with source 52db83b6. The preceding version `b7bb5bc6-44b2-4b4c-8411-31a39ceac819` had the same binding names. This records an unsupported path on those versions, not a platform limitation.

## When to reconsider

Only revisit if an owner needs unattended checks. Use the existing project connection, approval and removal flow. Require a private same-account service, no public scan route and an authenticated, project-scoped caller. First verify the version. Before any scan require an exact approved HTTPS page, bounded same-origin assets, no redirects, no cookies or forwarded headers, one session, a 30-second stop, no retries and no persistence. Enforce those limits in the scanner and end the browser on every exit. The existing upstream configuration cannot enforce this narrower job by itself.

Check [Browser Run bindings](https://developers.cloudflare.com/browser-run/reference/configuration/), [account limits](https://developers.cloudflare.com/browser-run/limits/) and [billing](https://developers.cloudflare.com/browser-run/pricing/) before approving a session. Free accounts include 10 browser minutes per day with three concurrent browsers. Paid accounts include 10 hours per month and ten concurrent browsers on the monthly average of daily peaks. Additional hours cost US$0.09 each and extra average concurrency costs US$2 per browser. Other workloads share the allowance. Do not assume unused capacity.

Nothing was installed. To remove a future pilot, disable the project connection, detach its binding, redeploy and verify that access stopped. Remove only the pilot Worker and its grants. Leave shared resources alone. If an owner later approves private report storage, redact before writing, set a short prefix-specific [R2 lifecycle](https://developers.cloudflare.com/r2/buckets/object-lifecycles/) and check removal of both reports and screenshots. No scheduled scanner or release gate is needed.
