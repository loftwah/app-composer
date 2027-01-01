# Did every target get the same release?

Compare your expected revision with a set of public build receipts before you announce a release. One missing response leaves the other results visible. A match proves agreement between the supplied records. Verify the live app separately.

Start with [plain TypeScript](plain/index.ts) for the small bundle. Choose [Effect](effect/index.ts) if your app already has Effect services or you want typed read failures and automatic interruption across several concurrent checks. Take either folder on its own. The two Workers share a wire format and test cases. Neither needs Composer, a provider account or a database to run locally.

## Try one recipe

Use Node 26.14.0 and pnpm 12.31.0. From this directory, choose `plain` or `effect`.

```sh
cd plain
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm exec wrangler dev --local --ip 127.0.0.1 --port 8787
```

Use a free port. Stop the server with Ctrl+C. Build runs TypeScript and a Wrangler dry run. Both examples disable public development and preview URLs. Before any authorised deployment, set your own Worker name and approved route in that folder’s wrangler.jsonc and use your existing deployment and verification procedure. Never send private receipts, secrets or personal data.

In another terminal try a **synthetic** stalled read. The guide times out and the other two targets match.

```sh
curl -s 'http://127.0.0.1:8787/check?scenario=timeout'
```

Then compare supplied records. Change the example app, revision, environment and targets together. Collect the actual receipts independently. This example has one missing target.

```sh
curl -s http://127.0.0.1:8787/check -H 'Content-Type: application/json' --data-binary @- <<'JSON'
{
  "version": 1,
  "event": "release-7",
  "app": "trail",
  "source": "1111111111111111111111111111111111111111",
  "environment": "preview",
  "targets": ["home", "guide"],
  "receipts": [{
    "target": "home",
    "app": "trail",
    "source": "1111111111111111111111111111111111111111",
    "environment": "preview",
    "status": "applied"
  }]
}
JSON
```

Expect `synthetic: false`, `code: review`, home matched and guide missing. Get the guide’s existing receipt and compare again. A missing receipt or unknown result never means the original write failed. Check the provider’s history before deciding whether any further action is safe.

## Contract v1 and handoff

- POST accepts up to 8 KiB, one to eight unique targets and at most one receipt for each. Use 1–48 lowercase letters, digits or hyphens for names and event IDs, starting with a letter or digit. Revisions are 40 lowercase hex characters. Status is `applied`, `rejected` or `unknown`.
- Read the report code even on HTTP 200. Each result has a target, attempts and code. Attempts count reads of the supplied records. The Worker never contacts the listed targets. GET runs scripted examples only. Try `denied`, `expired` or `duplicate` for zero reads, `partial` or `unknown` for reconciliation, `recover` for one successful retry and `failed` for a sanitised exception.
- The example has no protected actions. The fixture’s approval and seen-event set simulate trusted inputs. Repeating POST repeats a read-only comparison. There is no persistent replay protection here. In an existing executor resolve actor, account, approval, source, event and environment against its durable journal before admitting work. Never accept credentials, permission flags, commands or fetch destinations from a receipt.
- In [Effect 4.2.3](https://github.com/Effect-TS/effect/releases/tag/effect%404.2.3), decode with `Schema.decodeUnknownEffect`, supply a `Context.Service` through `Layer.succeed` and handle tagged failures before leaving the Worker boundary. Run at most two reads with `Effect.forEach`. Only a disconnected read gets one retry after 10 ms. Each attempt has a 250 ms deadline. Forward the `Effect.tryPromise` signal to the reader. For an acquired resource use `Effect.acquireRelease` inside `Effect.scoped`. The tests inject an interrupted reader and count cleanup before a third read can start. A fibre cannot undo an external write.
- Keep Alchemy and deployment credentials outside these handlers. Neither recipe changes another app’s dependencies. Both lock TypeScript 6.0.3 and Wrangler 4.177.0. The [Link Check source](https://github.com/loftwah/app-composer-linkcheck/tree/9cff98b) and [recorded runs](https://composer.loftwah.com/effect) are separate examples.

## Compare both

Install and build each folder, then run `node compare.mjs` here. It compares the contract, tests, HTTP status and full JSON across 13 scenarios and one supplied receipt. The first local Worker start caught a compatibility date newer than the runtime allowed. Both use 1 November 2026.

| Local measurement | Plain | Effect |
| --- | ---: | ---: |
| Wrangler dry bundle, gzip | 2.76 KiB | 89.20 KiB |
| Median response | 1.82 ms | 1.92 ms |
| 95th percentile | 2.44 ms | 2.81 ms |

Each local Wrangler server received the same 13 scenarios and then 32 consecutive three-target POSTs on loopback. Both returned identical scenario results. Network and development server overhead are included. The small timing difference does not predict production latency or billing. The visible trade-off is the extra 86.44 KiB for Effect’s built-in concurrency, failure handling and interruption.

## Open the local example guide

From this directory run `node guide.mjs ./receipt-guide` with a new output folder. Open `receipt-guide/index.html` or read `receipt-guide/guide.md`. The command runs the plain Worker’s synthetic GET examples in memory. It writes the example responses to `diagnostics.json` and describes the same operation in `openapi.json`. Nothing is uploaded. The guide excludes POST and accepts no saved records.

Look up `inspectReceiptV1` in OpenAPI. With the local Worker running as above, open `http://127.0.0.1:8787/check?scenario=recover`. The guide target should take two attempts. Change the scenario to `denied` and check for HTTP 403 and zero reads. Run `node --test guide.test.mjs` to repeat the comparison without a server.
