# Could the organiser change the meeting point after the source stopped?

The [public walkthrough and worksheet](https://composer.loftwah.com/platform/placement) use [one local run](creek-exit.json). The fictional walking club had a published notice, an organiser’s field sheet and a pending regional count. The second host kept the Sunday change, published new directions to gate three and restored that revision again. The first host was already off.

| Question | Result on 27 December 2026 UTC |
| --- | --- |
| EmDash on Node | The real EmDash API created, edited and published a post. A virtual passkey signed in again after another restore. Astro ran in local development mode. No production Node build or cluster qualification. |
| This Composer lab application | A Worker running in local workerd with D1 and R2 bindings exported a logical snapshot. A separate EmDash site on Node with SQLite and filesystem storage replaced the source. Its page and access checks are adapted code. |
| All of Composer | Unproven. No general transfer of Access, plugins, agent grants, co-editing, Worker bindings or Workers AI. |
| Independent failover | Unproven. Both runtimes used one Mac. There was no live cloud, cross-machine outage, replicated writer or DNS change. |

## Repeat the measured case

Use a clean checkout at [d0c129c7](https://github.com/loftwah/app-composer/tree/d0c129c7ebad18801061a21fce91bee850e9d5d7). The lab needs Node 26.14.0, pnpm 12.25.1, OpenSSL and a local Playwright Chromium installation visible to the repository browser loader. The run used Astro 7.5.3, EmDash 1.7.0, Wrangler 4.158.0 and its Miniflare 5.20261104.0-beta on macOS arm64. No cloud token or customer account is needed.

```sh
pnpm install --frozen-lockfile
mkdir -p output/creek
node labs/recovery/exit.mjs output/creek > output/creek/result.json

```

In the current guide checkout, run `node --test tests/workload-placement.test.mjs` for the worksheet. The pinned drill predates the worksheet. Run the drill only on a trusted local machine. The browser starts with no imported profile. The runner creates and removes its own directory, key, local services, browser and virtual credentials. Its disposable archive contains tracked source and lockfiles, schema, migration number, rows, media metadata, file hashes and the old route. The owner keeps the manifest digest separately. The runner checks the archive and data against that digest. Run IDs, local clocks and commits change the receipts. This is a reproducible rehearsal, not an archive of a real site.

### Checks in order

1. An authenticated write changed Saturday to Sunday. Reusing revision one failed. D1 then refused all writes to the walk and the export retained revision two. The reader and anonymous visitor could not fetch the private R2 sheet.
2. The local Worker stopped. A request to its old port failed. A wrong digest, damaged image and unsupported migration failed before target creation. The new database matched all six rows across the three tables, including the disabled owner, deleted record and one queued job with seven-day retention metadata. No deletion timer was tested.
3. One organiser signed in using EmDash setup and a virtual passkey. The migration explicitly bound this new identity to the active organiser. It copied no bearer secret. Anonymous access to the sheet failed. The public image and private sheet matched their original hashes. The old URL returned 301 and the public article had a canonical link.
4. A browser saw the saved draft stay private until explicit publication through the native API. The updated page showed the new meeting point and usable packing list at phone and desktop widths. The media is served by two application routes, outside the EmDash library.
5. A scheduled local delivery consumed the queued operation. The regional service committed before timeout. A read recovered its identity and a deliberate replay counted once. The fixture held its counter in memory across a listener restart. It would need durable deduplication in a real service.
6. Quiescent SQLite snapshots and copied media restored into another directory. A new Node process served the latest directions after the first destination stopped. The same passkey signed in again. The disabled account, deleted record and confirmed operation survived.

The lab objective was no loss of an acknowledged edit and an editable public result within one minute. The measured interval from write freeze to first public article was 5.811 seconds. Target creation to that read took 5.732 seconds. The second backup and restore took 4.800 seconds. The full scripted run took 11.552 seconds. No mid-run human intervention. Setup, dependency installation and earlier development retries are outside that sample. No provider requests or billed infrastructure. Electricity, workstation cost and staff time remain unpriced. These observations supply no production recovery guarantee.

## Regional contract and responsibility

The fixture admits HTTPS on one loopback address with a pinned test certificate and fixed port. The certificate covers 127.0.0.1. There is no DNS lookup, VPC binding, remote TLS test or general TCP tunnel. The source Worker refuses outbound fetch. The independent delivery client sends no plaintext credentials and accepts no caller-selected route. Verify private DNS, certificate trust, egress and service policy anew before selecting [Workers VPC](https://developers.cloudflare.com/workers-vpc/configuration/vpc-networks/). Tunnel reachability alone cannot validate TLS.

`PUT /v1/teams/creek/lab/count-01` takes a server-held bearer identity, version 1, walk 1 and approved revision 2. GET reads the same operation. A successful receipt adds the operation ID and count. A wrong route fails locally. An untrusted certificate, rotated key, unavailable endpoint and previous approval all stop the write. No automatic retry. After 300 ms the result is unknown. Reconcile by ID before considering a resend. One read took 2.54 ms for 61 response bytes. The replay used 96 application body bytes combined. TLS, headers and DNS overhead are excluded.

The release owner controls the application revision. The data steward owns the snapshot and identity mapping. The regional operator owns the count and retention. Keep [provisioning approvals](https://github.com/loftwah/app-composer/issues/219) separate. No lab receipt authorises a deployment. Assign each property to one writer, for example Wrangler for Worker bindings, Terraform for the regional database and the cluster controller for its workload. Freeze incoming writes, drain or reconcile inflight IDs and keep the source read-only through verification. To return after a destination edit, fence it and transfer the latest state and completed IDs to a compatible target first. The second restore tested that path on Node. Reverse migration to D1 remains untested.

## What has to move?

| Dependency | Disposition and owner |
| --- | --- |
| Git, code, licences and lockfile | Portable unchanged as source. The maintainer preserves licences, registry access and an offline package cache. A production image registry remains untested. |
| D1, R2 and redirects | Export and adapt. Data steward checks schema, grants, revision, tombstones, retention metadata and object bytes. One public route and one redirect. |
| Authentication, KV, Access and secrets | Recreate custody and remap identities deliberately. No session transfer. No production Access or KV in this case. Issue new scoped keys from the owner’s secret store and revoke obsolete ones. |
| Service bindings, Durable Objects, Queues and Workflows | Rewrite where used. This case uses a table and a timed local dispatch. No equivalent delivery guarantee claimed. |
| Registrar, DNS, certificates, release and billing | Operator-managed. No public cutover. Separate owners must approve certificate, traffic and rollback changes. |
| Backups, logs and external API | Export and adapt. Keep protected copies and audit history outside the failing account. The simulated regional service remains a dependency. No cross-provider monitoring or recovery evidence. |

For the walking club, keep the regional counter under its existing owner until the replacement can reconcile acknowledged IDs. The public notice can move independently. The worksheet compares this option with keeping a working EKS setup, simplifying a container stack on AWS and moving a compatible workload. Direct infrastructure tooling remains responsible for its own resources. The lab adds an accountable handoff, six checked rows, two verified files and one reconciled operation. No measured cost advantage follows. Compare compute, database and media storage, backups, transfer, logs, security licences, support, operator time and dual running at the same service level. Document exact audit requirements separately from sampled analytics.

[EmDash Node deployment](https://docs.emdashcms.com/deployment/nodejs/) · [Separate cluster qualification](https://github.com/loftwah/app-composer/issues/252) · [Case study evidence](https://github.com/loftwah/app-composer/issues/360)
