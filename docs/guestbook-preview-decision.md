# Can I preview Guestbook from my phone?

Use the [standalone Guestbook](https://guestbook.loftwah.com/) to see the current release. For a source change today, use the [local development instructions](https://github.com/loftwah/app-composer-guestbook#readme) in a separate checkout with fictional entries.

**Remote preview is on hold.** The [review](https://github.com/loftwah/app-composer/issues/772) settled the first experiment. It gives [Guestbook](https://github.com/loftwah/app-composer-guestbook) one job on a spare Computer through Oyster. The target is an isolated preview, with the specific machine and its installed versions still to verify. No shared machine, new grant, billable start or production release follows from this decision. [Host qualification](https://github.com/loftwah/app-composer/issues/422) comes next.

## Who can do what

```text
Owner on phone → EmDash → selected Guestbook project and source revision
                            ↓ manual request under project authority
                  Oyster → Shed on one authorised Computer
                            ↓ one dev server with fictional data
                  owner confirmation → separate private preview site
                            ↓ bounded observation
                  EmDash → same job and evidence for the chosen agent

Reviewed GitHub change → existing release guard → Cloudflare
                                                   ↓
                                independent source and visitor checks
```

The lower path retains its own approvals. An agent can propose the change. No Cloudflare deploy credential or Oyster owner key goes to the Computer, preview page or agent. The existing media connection cannot authorise a shell.

- ~~Trellis webhook or Bonsai bridge for this request~~. Call Shed through Oyster. Reassess Trellis separately after its redesign.
- ~~Push an Oyster App to release a Worker site~~. [The Artifacts correction](https://github.com/loftwah/app-composer/issues/772#issuecomment-6949741527) concerns Oyster Apps. On the reviewed self-hosted path a person merges in Bonsai. Hosted candidate review is a separate path. External builds, candidate previews and human acceptance need their own version and installation proof before use. [Composer source workspaces](https://github.com/loftwah/app-composer/issues/717) remain independent.
- ~~A second job queue or render farm~~. A small checkpointed render can follow only if the preview proves useful.

## Source review on 26 December 2026 UTC

Registry reads matched the package manifests at [Oyster 0.96.0](https://github.com/fungi-computer/oyster/blob/8beecdc1f0769d2100fb1014ad6c794f5f6ceba3/package.json), [Computer 0.29.0](https://github.com/fungi-computer/computer/blob/4ff5738d6ec455f0a8ce8179fd6ba98920546ff4/package.json) and [Shed 0.20.0](https://github.com/fungi-computer/shed/blob/f3f2ce8197807f72b8b4c54ba84d871c8ba61b9d/package.json). The [release table](https://docs.fungi.computer/reference/versions-that-work-together) lists Oyster with Fungi 0.167.0. This is a comparison point. No pilot installation or compatible set was attested.

| Published interface | What the selected installation must prove |
| --- | --- |
| [Scoped server calls](https://docs.fungi.computer/guides/call-an-app-from-your-own-server#run-a-process-with-shed) | Verify the person, project, installed versions, available capacity, one Computer and authority for Shed. A Computer pin alone leaves repository access unresolved. Require an isolated checkout and demonstrate denied access outside it. No suitable grant verified. |
| [Port previews](https://docs.fungi.computer/guides/run-your-own-oyster#port-previews) | Require a separate registrable site, wildcard TLS and routing, an origin per Computer and port, and owner confirmation. [The original one-hour estimate](https://github.com/loftwah/app-composer/issues/772#issuecomment-6949678562) needs a measured expiry. Check unauthorised access, expiry and removal. No pilot domain or expiry verified. |
| [Shed methods](https://github.com/fungi-computer/shed/blob/f3f2ce8197807f72b8b4c54ba84d871c8ba61b9d/README.md#reference) | Save the request ID before start. Reusing it with identical input must find the same process. A changed command must conflict. Verify only the initiating key can read logs, restart or stop its process. No job started. |
| [Lifecycle](https://docs.fungi.computer/concepts/computer-lifecycle) | Reconnect to the original process after tab loss. Sleep or stop ends the process. Verify file persistence before restarting. Use a new request ID for restart and retain the parent ID. Revoking access can leave a running process for the owner to stop. No wake, stop or grant change tested here. |

## What would qualify the pilot

1. Under [#422](https://github.com/loftwah/app-composer/issues/422), record the approved host and isolated source, current commit, declared development command, actual port and preview expiry. Check denied access before any change. If a prerequisite is missing, report which one and use the local path.
2. On a phone, open the preview, make one reviewed change through GitHub, check the new revision, stop and restart. Inspect the same result from EmDash. Preserve the existing checkout and remove the test exposure. No other job may be interrupted.
3. Use the [job contract in #597](https://github.com/loftwah/app-composer/issues/597) for actor, request, process, timestamps, bounded log cursor, state, reason and checked output. A lost response stays unknown until reconciled. An exit code of zero still needs an independent browser check.
4. Attribute actual time and cost under [#220](https://github.com/loftwah/app-composer/issues/220). Shed reports no process price. Keep unknown cost visible. Check hosted credit and self-hosted infrastructure separately. No automatic keep-awake.
5. Link that one record from [#935](https://github.com/loftwah/app-composer/issues/935) and [#997](https://github.com/loftwah/app-composer/issues/997). Any later approved release needs its own deployment identifier, exact served revision, rollback path and [customer replay](https://github.com/loftwah/app-composer/issues/11).
