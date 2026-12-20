# When a project says done

**Defer Rex.** The signed-in [Maestro Command Centre](https://composer.loftwah.com/_emdash/admin/plugins/composer-stacks/command-centre?repo=loftwah%2Fapp-composer) showed the GitHub source, issue links including [release evidence](https://github.com/loftwah/app-composer/issues/11), update times and a warning where pull request checks were unread. It could answer what shipped. During [the private appearance trial](https://github.com/loftwah/app-composer/issues/1014#issuecomment-7881792258), the first tool run failed on a local directory alias. The local test runner explained the failure. The project report couldn't tell us why that test stopped. We have no evidence that another session layer would resolve it faster.

## Observed on 20 December 2026

- Signed-in Chrome checked Maestro at 06:19 UTC. The GitHub-only route worked without a terminal connection. The [source adapter](../../../src/lib/command-centre.ts) uses bounded repository reads. Its [contract](../../../src/lib/command-centre-contract.ts) separates unknown sections, pull requests and live build evidence. The existing [workspace authority](../../../src/lib/media-capability-runtime.mjs) scopes Oyster and Prints to media jobs. It conveys no terminal access.
- This Mac had Node 26.14.0 and Codex CLI 0.174.0. `rex api list --json` failed before method discovery because the shell could not find Rex. No Rex app appeared in Applications or Spotlight, no Rex session context was set and no remote host or session was selected. An installed Ghostty terminal alone cannot satisfy [Rex discovery](https://www.superlogical.com/rex/docs/automate/server-api).
- The Fungi and Oyster commands were absent from PATH. We examined the [Computer process owner](https://github.com/fungi-computer/computer/tree/e1e2a86509b22de37fffcf9f35eb7ff97aa5cdd3), [Shed controls](https://github.com/fungi-computer/shed/tree/04d9093f8847335b1742f90a985a6618bb03a063) and [upstream clarification](https://gist.github.com/liltechnomancer/29f9e94f05c80bde0fc27e21f2b941b5). On an awake hosted Computer use its existing process list and attach operation. Shed controls the Computer. A Rex session needs an available host. Neither supplies evidence that production changed. No connection, permissions, OSC integration or host lifecycle changes were made.

## Repeat the boundary check

```sh
node scripts/identity.mjs
node --test benchmarks/operations/session-observation/contract.test.mjs
node --test tests/command-centre.test.mjs tests/media-workspace-authority.test.mjs
```

The fourth check runs the real local #1014 regression test on a selected checkout and observes process start, test success and exit. It uses an explicit issue association. Only source, timestamp, state, next step and issue link leave the observation. The earlier failure and later successful replay establish no approval wait. The [main commit](https://github.com/loftwah/app-composer/commit/bb0fc32a) and [tooling receipt](https://github.com/loftwah/app-composer/issues/11#issuecomment-7881792023) establish integration separately. There was no runtime release for that tooling change.

The other three checks use **synthetic** inputs. The fixture models a fresh observation for one selected workspace, host, session, generation and repository. It bounds freshness at 30 seconds for this exercise. A missing event, replay, malformed status or unrelated session yields the same unknown section. On revocation, exit, cancellation or a sequence gap, discard the observation and require a newly authorised snapshot. A permission question sends the reader back to the originating session. No terminal payload, session URL or approval enters the board.

This is a projection fixture. It cannot prove a live Rex session or a Fungi comparison. Revisit only with an already authorised running host and selected session. Discover the installed read methods, observe a real interruption and reconnect, and measure time to identify the cause against the existing client. Require a clear improvement before building anything in [#658](https://github.com/loftwah/app-composer/issues/658) or [#597](https://github.com/loftwah/app-composer/issues/597). Leave [#422](https://github.com/loftwah/app-composer/issues/422) independent.
