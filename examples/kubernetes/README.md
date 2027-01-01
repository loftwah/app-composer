# Move Field notes to a local Kubernetes cluster

A reader can see a published title. An editor can sign in with a passkey and publish from EmDash. The example runs without an App Composer account or a call back to Composer. Keep the Cloudflare installation for the full set of services.

## Run once on a disposable host

Use an arm64 Docker host with Docker save --platform support, k3d 5.8.3, kubectl, OpenSSL, Python 3, Node 24, npm and Chrome. Use a clean working folder. Reserve loopback ports 14321, 14324 and 18333. The cluster name finish252 and image finish252:v3 must be unused. Leave other contexts alone. Check the archive digest against the platform guide before extraction. The included checksums detect changes after extraction.

```sh
tar xzf field-notes-v1.tgz
cd field-notes
python3 review.py
bash prepare.sh
export KUBECONFIG="$PWD/local.config"
kubectl -n handoff port-forward svc/site 14321:4321 &
site=$!
kubectl -n handoff port-forward svc/media 18333:8333 &
media=$!
npm install --no-save --package-lock=false --ignore-scripts playwright@1.67.0-alpha-2026-12-17
node journey.mjs
bash recover.sh
bash fault.sh
kill "$site" "$media"
kubectl -n handoff scale deployment/site --replicas=2
bash roll.sh
kubectl -n handoff get pods -o wide
bash drain.sh
k3d cluster stop finish252
```

Run from this directory. Wait for both forwards before the browser check. The browser maps media:8333 to the local forward to preserve the host signed by the S3 adapter. A regular browser can read the site on localhost:14321. The passkey lives only in the test browser. Use a new fixture for another setup run. Keep local.config and the cluster private. Stopping retains the volumes. Remove only your disposable cluster after checking its identity and retaining the evidence you need.

## Results on 1 January 2027 UTC

Tested on local Linux arm64 with k3s 1.31.5+k3s1, Node 24.24.0, Astro 7.5.8, EmDash 1.8.0, PostgreSQL 16.16, Valkey 8.1.13 and SeaweedFS 3.92. The lock and images.txt pin dependencies. release.json identifies the Composer source baseline and observed site image, which can change on rebuild. The receiving operator patches the images and adapters. Review the lock and upstream notices before distributing any images. EmDash, Astro and Node use MIT licences, PostgreSQL the PostgreSQL Licence, Valkey BSD-3-Clause and SeaweedFS Apache-2.0. Image layers include separately licensed software.

| Check | Result |
| --- | --- |
| Anonymous reader and editor | Draft absent, published title visible, admin assets loaded, private media API returned 401. Registration, logout, replay denial, new passkey login and forced store expiry passed. A second pod accepted the live session. |
| Media | Signed upload and confirmation passed. A downloaded PNG kept its MIME type and SHA-256 after copying to a restore prefix. Anonymous and other-bucket access returned 403. A different namespace could not reach the protected bucket service. |
| PostgreSQL | Missing table error surfaced after an interrupted transaction. Two concurrent clients claimed the same scheduled slot once. A separate database restored the published post and ready media rows from pg_dump. |
| Failure | Stopping PostgreSQL produced 503 in 8 ms. The title returned after restart. The first overlapping drain also returned 503. Repeating the site eviction alone kept the other node serving. A configuration rollout and undo passed. The stores have single local volumes. Loss of a storage node remains a downtime risk. |
| Earlier failures | Astro filesystem sessions failed in the unprivileged image. A missing live loader hid published posts. Two volume slots stopped uploads. Anonymous listing worked until explicit bucket credentials and policy were mounted. The final fresh namespace passed with shared sessions, the loader, sixteen small volumes and restricted ingress. |

Keep this fixture isolated. TCP readiness alone missed the database failure. EmDash reported SQLite-only full-text search as unavailable. The claim test proves uniqueness in SQL only. No scheduler is enabled. The site includes no third-party plugins. Reject untrusted plugin requirements until a separately tested isolation boundary enforces CPU, time, memory, egress and subrequest limits. Native code is trusted. This fixture has no public ingress, Access validation or equivalent edge rate denial. Do not expose it.

## Prepare an EKS deployment plan

1. Start with release.json. Retain the owner, app version and schema. Build and scan the locked image for the target architecture, record its digest, and use a dedicated namespace, service account, least-privilege RBAC and enforced network policy. Separate incompatible tenants into independent trust zones. Replace local databases with private managed PostgreSQL and TLS-protected shared sessions. Store credentials in a managed secret store and rotate them. Never copy the local config.
2. Associate the service account with an EKS Pod Identity role via the installed agent. Grant only the app bucket and prefix. Remove static S3 credentials. Confirm the actual SDK identity, denied sibling access, regional endpoint, signed upload host, browser CORS and revocation before enabling writes. Keep S3 versioning, retention, deletion and encryption policy aligned with the database.
3. Allow traffic only through TLS ingress with validated identity, issuer, signature, audience, expiry and workspace checks. Restrict admin routes to private operators. Deny direct origins and fail closed when rate enforcement or identity is down. Require a denied over-limit test. Keep two or more stateless replicas spread across zones, budget for disruption, tune CPU and memory from load tests and autoscale only after measuring database connections. Replace TCP readiness with application and dependency checks. Drain in-flight requests on termination.
4. Freeze writes. Take a database backup and versioned object inventory. Rehearse restore into a separate environment, verify counts and hashes, apply compatible migrations once under lock, then canary the image and run the journeys. On failure stop new writes, restore matching versions, revoke sessions and return traffic to the previous verified writer. Preserve deletion requests across rollback. Keep scheduled work off until a fenced, idempotent executor is available.
5. Assign an on-call owner to latency, errors, denied access, connection pressure, volume limits and restore alerts. Redact cookies, signed URLs and identities from logs. Agree a spend ceiling and retention window before provisioning. On exit verify the replacement, revoke roles and routes, retire the cluster and expire backups on schedule.

AKS needs a federated workload identity bound to its service account and a separately implemented Azure Blob adapter. GKE needs Workload Identity Federation for GKE, ADC verification against the intended bucket and a native GCS adapter. Test allowed and denied objects and revocation on each. All provider tests remain pending.
