# What comes back when you restore a notebook?

**Keep Composer's shared operation checks. Do not adopt another transport for this workflow.** In the [two-project brief](brief.json), a viewer must be able to read Lantern without changing its stored note. Composer refused the save. Cloudflare OS let the viewer change a snapshot. The next read from that copy reflected the viewer's edit. The owner's copy still said “Hall 1”. That's useful for trying changes privately. A product offering both modes should tell people which copy they're editing.

## Walk through the evidence

The [Composer fixture](check.mjs) exercises native draft handlers. [Workshop](workshop.case.ts.txt) runs the real local Cloudflare OS Workers through Cap'n Web. The [VibeSDK case](checkpoint.case.ts.txt) reaches the SQLite workspace checkpoint, with schema and note represented as files. Only the first two create application instances.

| Step | Composer | Cloudflare OS | VibeSDK checkpoint |
| --- | --- | --- | --- |
| Start | Generate source and seed independent databases | A scripted agent proposes a gadget and writes its server. The owner merges it. | Write schema and note files to separate test objects |
| Reopen | Read a draft by ID | Reconnect as the owner and read via gadget RPC | Load the bytes from a fresh checkpoint reader |
| Change | Append “Check again on Friday.”, reject an old revision and authorise adding Place | Save the same sentence. A second scripted turn reads and revises the server. The original commit remains current until merge. | Rewrite the body, then the schema. Read back the body before adding Place. |
| Share | Bell reads Lantern. Viewer save and reverse access fail. A revoked agent grant fails. | Cross-workspace opens fail. The snapshot viewer cannot open the live gadget or read source. Removing access stops the next open. | Separate objects preserve different bytes. User access untested. |
| Restore | Reimport source bytes and note fields into fresh databases with new draft IDs | Installing a blueprint starts with an empty note. Importing saved JSON restores it. | A schema file alone leaves the note missing. Restore both files into a fresh object. |

Both notes kept the extra sentence. Lantern finished in Hall 1 and Bell in Hall 2. No test establishes recovery of credentials, media or full revision history. A checkpoint of workspace files cannot establish recovery of application records or an Artifacts rollback.

The same RPC method carries owner and snapshot writes in Workshop. Its target determines where those writes land. Composer's existing handlers use current membership, source and grant checks. The fixture checks these in process. Neither a browser integration nor an MCP session was exercised here. Introducing another RPC adapter would still require checking the caller, resource and accepted revision.

### A reproducible wrong turn

Open a fresh Workshop agent session and try the upstream `reopen()` helper before the first chat. Its 30-second workspace lookup timed out because an untouched workspace is [provisional](https://github.com/cloudflare/cloudflare-os/blob/f224c8cbc1f9f45c9d3e4b6d7b46c99bf144b6d4/packages/workshop-shared/src/api.ts#L1364-L1380). A different attempt created the gadget in a separate human chat. The agent's read and write both reported a missing APP binding even though the turn completed. The final case creates the gadget through the same agent, checks all four tool outcomes, compares the committed server byte for byte and reads the saved note. A completed turn alone would have missed the error.

Seven additional upstream controls covered stale changes on separate and conflicting lines, reverting proposed code, restart, denied actions, lost replies and approval ordering. Treat a simulated action as a proposal. Approval permits an attempt. Execution can still fail. Recheck current state before retrying and keep any provider confirmation separate. These tests use a fixture gatekeeper. **No provider action was confirmed.**

## Replay

26 December 2026 UTC on Apple silicon. Composer source `84a7ad253a8bf66002cfe4454303ce0920f72926`, Node 26.14.0, Bun 1.5.0 and the upstream pnpm 11.17.0. Use a frozen Composer checkout. Download and unpack these public source archives into **new disposable directories** with their top-level directory removed. Review the archives before running build scripts.

| Directory | Archive | SHA-256 |
| --- | --- | --- |
| os | [Cloudflare OS f224c8c](https://codeload.github.com/cloudflare/cloudflare-os/tar.gz/f224c8cbc1f9f45c9d3e4b6d7b46c99bf144b6d4) | `45a0a7e5de2d3ac38cf0564eecb3b8428f7230393e3348be992dbb85e1a3c9cc` |
| vibe | [VibeSDK 32c9e42](https://codeload.github.com/cloudflare/vibesdk/tar.gz/32c9e429cd2712ea5959a89f65ae434162b89229) | `4afc664bc094be962ff761ad2e8475b75b8bb0d65184b8484ed864ee1cc25a51` |

From Composer's root, set `trial` to the absolute path containing those directories. Point PATH at the installed tools. Use an empty home with no sign-in or provider configuration.

```sh
(
  set -eu
  mkdir "$trial/home"
  local_trial() {
    env -i PATH="$PATH" HOME="$trial/home" CI=true WRANGLER_SEND_METRICS=false "$@"
  }
  (
    cd "$trial/os"
    local_trial pnpm install --frozen-lockfile --ignore-scripts
    local_trial node packages/api-schema/scripts/generate.ts --if-stale
    local_trial env VP_RUN_CONCURRENCY_LIMIT=1 pnpm exec vp run -F @gadgets/integration-tests build:test-gatekeeper
  )
  (cd "$trial/vibe" && local_trial bun install --frozen-lockfile --ignore-scripts)
  local_trial node benchmarks/cloudflare-composition/notebook/compare.mjs "$trial/os" "$trial/vibe"
)
```

The [runner](compare.mjs) checks two fixture file digests, creates temporary test files without overwriting existing ones and removes its files afterwards. Discard the scratch directories after review. No upstream changes are submitted.

| First verified local read | Lantern | Bell |
| --- | ---: | ---: |
| Composer, generation through draft read | 79 ms | 52 ms |
| Workshop, first scripted turn through saved note read | 137 ms | 112 ms |
| VibeSDK, write through checkpoint file read | 5 ms | 3 ms |

One run per row. Setup excluded. No human intervention during the final runs. These clocks measure different operations. They cannot rank engines. Workshop selected one notebook case and seven upstream controls. The two filters each skipped 18 unrelated tests. The VibeSDK file case passed. Composer checked two projects.

Workshop used its test environment, gadget execution enabled, compatibility date 2026-09-04 and flags `allow_irrevocable_stub_storage`, `global_fetch_strictly_public` and `nodejs_compat`. Its network interceptor served a deterministic script under the fixture ID `@cf/zai-org/glm-5.3`. No real model was invoked. The other arms requested no model. Zero billed inference, provider retries or hosted spend. Local compute cost unknown.

VibeSDK used its Workers test pool, compatibility date 2024-12-12 and `nodejs_compat`. Full [setup](https://github.com/cloudflare/vibesdk/blob/32c9e429cd2712ea5959a89f65ae434162b89229/scripts/setup.ts#L256-L292) requests account credentials before the local-only choice. No account bootstrap, AI Gateway, hosted preview or Artifacts service was authorised. The end-to-end VibeSDK arm and comparable model run remain blocked. A public walkthrough or external submission needs separate approval.
