# Deployment handoff: blocked on an authorised target

Status as of **25 October 2026**. The app is a finished local candidate, but it is
**not deployed**. No Cloudflare Worker, D1 database, bucket, hostname, Access policy
or secret was created for it.

## Why deployment stopped

A read-only inventory of the existing Cloudflare account (`Loftwah`, account
`1003dc1d93af0ebea56b2f1252f89627`) found no target for this app:

- 117 Workers, 19 D1 databases, 16 R2 buckets and 18 Worker custom domains;
- no name containing `riverton`, `rowing`, `self-use`, `selfuse` or `lane-c`;
- no Workers for Platforms dispatch namespace (the API returned 403);
- no existing unused preview target that belongs to this app. The
  `app-composer-preview`, `composer-*` and `*-preview` resources are other
  products' release targets and must not be repurposed;
- creating a new Worker and database was outside this run's authority.

The inventory is stored outside the repository in the ignored lane evidence. The
remaining authority is an owner decision: authorise one isolated development
Worker plus one D1 database, and one reachable hostname (a `workers.dev` hostname or
a reviewed custom domain).

## Candidate identity

- Candidate source: `labs/self-use-club/app` at app tree
  `a2e4c2fa7c02bd4d0134f8a92e42036fd137f3c8`, baseline commit
  `fc53f0f079d7a5776899ff4bcdc2e47d4058dc3e`.
- Worker build (`pnpm build`, Wrangler 4.152.0 dry run):
  `dist/worker.js` **106,233 bytes**, **22,609 bytes gzip**, SHA-256
  `2d1587d16c06636494dbdf9b48b9e8ca783322ce491aa9bf0daf410e6ebe7b2f`.
- Migrations: `0001_init.sql` SHA-256
  `38ffc7a7be3b26e91095d8fd5fee1b168cb6949ad6d7ac6c6b66f8bae12c08aa`,
  `0002_volunteers.sql` SHA-256
  `d1f4c588f43e7a756ed14b4cda50e246eaa346a6000df12eac11b04f120da277`.
- Checks at this source: `pnpm check` **18/18 tests**, `pnpm build` clean. The
  built `dist/worker.js` itself passed both browser journeys (10 + 10 steps) on a
  fresh local D1, with no unexpected console errors.

## Local cf migration for #2289

At Composer revision `b1eb3702`, the Wrangler baseline and the migrated
`cf build` produced identical Worker bytes with the digest above.
`cf migrate --wrangler-config wrangler.jsonc --dry-run` and the scoped migration
both reported changes to `cloudflare.config.ts`, `package.json` and
`pnpm-lock.yaml`. Both exited nonzero for one required manual change.
The D1 migration directory now travels with `cf d1 migrations apply` as
`--dir migrations`. The cf 1.1.0 runtime rejected Wrangler 4.152.0, so the
fixture pins Wrangler 4.172.0 as its bundler.

The local scripts share `.wrangler/state` with earlier runs. The Worker keeps
its fictional D1 ID `00000000-0000-4000-8000-000000000000`, localhost origin,
compatibility date and flags. Worker and preview URLs remain off. The local
admin token is passed only to the development server.

## Operator steps

Run from `labs/self-use-club/app` only after the owner names and approves an
isolated target and hostname. Confirm the account with `pnpm exec cf auth whoami`.
The resource commands below use remote resources. Keep the local scripts and
fictional owner token separate from this release.

1. **Create the isolated database.** Run
   `pnpm exec cf d1 create --name riverton-rowing-club` once. Record its UUID
   as `D1_ID`. Set the `DB` binding ID in the reviewed release copy of
   `cloudflare.config.ts` to that UUID. Keep the Worker name
   `riverton-rowing-club`.

2. **Set a reachable origin.** Set `PUBLIC_ORIGIN` to the final HTTPS origin.
   Enable `workersDev` for an approved workers.dev target or configure the
   approved custom domain. Keep `previewUrls` off.

3. **Prepare the owner secret.** Store a newly generated `ADMIN_TOKEN` in
   a private JSON file outside the repository. Set `SECRETS_FILE` to its
   absolute path. The deployment uploads it with the Worker version.

4. **Preserve the pre-deploy state.** For a new database, record its empty
   state. For an existing target, export it through the D1 dashboard, verify
   the export and record the recovery bookmark before making changes.

5. **Apply both forward migrations before serving code.** Confirm `D1_ID`
   matches the approved target. The home page needs the volunteer tables.

   ```sh
   pnpm exec cf d1 migrations apply "${D1_ID:?}" --dir migrations
   pnpm exec cf d1 migrations list "${D1_ID:?}" --dir migrations
   ```

6. **Deploy the reviewed source.** Check the dry run against the named
   Worker, route and database before the separate upload. Record the Worker
   version ID and deployment timestamp.

   ```sh
   pnpm check
   pnpm build
   pnpm exec cf deploy --prebuilt --dry-run --no-provision
   pnpm exec cf deploy --secrets-file "${SECRETS_FILE:?}"
   pnpm exec cf workers deployments list --worker riverton-rowing-club
   ```

7. **Verify the approved origin and database.** Set `PUBLIC_ORIGIN` to the
   same HTTPS origin used in the Worker configuration.

   ```sh
   curl -fsS "${PUBLIC_ORIGIN:?}/healthz"
   curl -fsSI "${PUBLIC_ORIGIN:?}/"
   pnpm exec cf d1 raw "${D1_ID:?}" --sql "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;"
   ```

   `/healthz` must return `{"ok":true,"app":"riverton-rowing-club"}`. Check the
   D1 binding points at the database created in step 1, and that the response has
   the CSP and `X-Frame-Options: DENY` headers.

8. **Exercise the live journey with fictional records only:**

   - visitor reads `/`, an event, `/notices` and `/volunteer`;
   - an invalid enquiry is refused with 422 and preserves the form values;
   - a valid fictional enquiry is saved and its reference is recorded;
   - anonymous `GET /admin` redirects to sign-in; anonymous `POST /admin/events`
     returns 401 and writes no row;
   - the owner signs in with the real secret, reviews the enquiry, edits and
     publishes an event, and a fresh visitor sees the change;
   - the owner creates a capacity-limited volunteer role, two fictional people
     sign up, a third is refused at capacity, and raising capacity keeps both
     sign-ups;
   - compare counts and rows before/after the volunteer step: existing events,
     notices and enquiries must be unchanged.

9. **Record rollback and recovery boundaries.**

   - The first release has no earlier version. Record its ID. To roll back
     a later release, use `cf workers deployments create` with the approved
     Worker name, percentage strategy and the previous version at 100%.
     Preview with `--dry-run` first. Confirm the older code can read the
     existing schema and repeat the health checks.
   - Preserve the additive tables. For separate data recovery use the export
     or the D1 Time Travel bookmark within its retention window. Review
     `cf d1 time-travel get-bookmark` and `cf d1 time-travel restore` against
     the approved database ID before a separately authorised restore.
   - Rotating `ADMIN_TOKEN` invalidates existing owner sessions.
   - Email delivery, payments, backups, restore drills and load/concurrency remain
     untested and unsupported.

## What remains unproven

A deployed Worker, remote D1, real hostname/TLS, a real owner secret, live
enquiry review, live additive migration, code rollback, D1 Time Travel restore,
email/payment, rate limiting, concurrency and physical-device/assistive-technology
acceptance are all still unproven. The local evidence is honest about that
boundary: [`docs/evidence/selfuse-club-20261025/`](../../docs/evidence/selfuse-club-20261025/README.md).
