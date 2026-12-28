# App capabilities as code

Published 7 November 2026 at `/capabilities` (human) and `/capabilities.json`
(machine). First delivered slice of [#412](https://github.com/loftwah/app-composer/issues/412).

## What it is

A small, strict catalogue of **verified operations the shipped mini-apps already
support**. It exists so a user-selected agent can discover the real transport,
availability and permit for an operation without scraping prose or guessing an
API.

It is not a second app registry, an executor, a marketplace or a permission
grant. The mini-app manifest, composition lock and release controls remain
authoritative. An entry never contains a token, guest code or owner credential.

## Shape

`src/lib/app-capabilities.ts` exports one validated `appCapabilities` array. Each
app names its independent repository, public origin, storage owner and bounded
guides. Each operation names:

- a stable `name` and human `description`;
- `kind`: `read` or `effect`;
- the real `method` and relative `path` (templates may use `:resource`);
- `availability`: `public`, `guest-invitation`, `owner-scope` or `local`;
- the exact `requires` permits;
- `confirmation` (must be true for every effect);
- the date it was last verified.

Validation fails closed on unknown apps, duplicate operations, unsafe paths,
public effects, unconfirmed effects, invented fields and credential-like fields.
`tests/app-capabilities.test.mjs` exercises the positive and negative cases.

## Optional app-owned declaration

An app may add one optional `agentCapabilities` object to its existing
`app.manifest.json`. It describes operations the app already supports; it never
grants permission, executes code or carries a credential. The declaration is
additive: manifests without it continue to validate.

```json
{
  "agentCapabilities": {
    "version": 1,
    "ui": "https://guestbook.loftwah.com",
    "storage": "app-owned",
    "operations": [
      {
        "name": "read-invitation",
        "description": "Read one visitor book's current invitation state.",
        "kind": "read",
        "method": "GET",
        "path": "/r/:resource/api/invitation",
        "availability": "public",
        "requires": ["none"],
        "confirmation": false,
        "verified": "2026-11-06"
      },
      {
        "name": "submit-postcard",
        "description": "Submit one short postcard for owner review.",
        "kind": "effect",
        "method": "POST",
        "path": "/r/:resource/api/guest-postcard",
        "availability": "guest-invitation",
        "requires": ["guest-invitation-code", "consent"],
        "confirmation": true,
        "verified": "2026-11-07"
      }
    ]
  }
}
```

The same operation rules apply as the catalogue: stable names, safe relative
paths, bounded requirements, date-stamped verification, no public effects and no
effect without both confirmation and a stated permit. `ui` and `storage` are
optional pointers to the app's existing interface and owned state.

Validation is read-only and can run against any independent checkout:

```sh
node scripts/validate-app-manifest.mjs ../app-composer-guestbook/app.manifest.json
```

Composer reads Guestbook operations from the reviewed composition lock and
validates them with the same rules as the catalogue. An independent release
changes this listing only after Composer adopts it.

Read the invitation before offering a contribution. When it accepts entries,
the `Guestbook-Submission` response header tells you which form is available.

- `submit-message` uses the text form with its single-use ticket and optional
  name. Visitors can download a local copy. The image stays on their device.
- `submit-postcard` uses the guest code and browser-rendered image.
- `closed` means no submission is available.

For older responses without the header, open the invitation page and follow
the form it provides. Both modes require consent and create a private pending
entry. Only the owner can approve publication.

## Link to Loftwah’s current invitation

Use [Leave a message](https://composer.loftwah.com/leave-a-message) for a
visitor link. The browser opens the current form when the book accepts
entries. Otherwise it opens the collection. The link keeps working when the
owner changes the invitation revision.

For a workflow, make one public read when someone asks to leave a message.
Send no cookies, credentials or query parameters.

```sh
curl -sS -H 'Accept: application/json' https://composer.loftwah.com/leave-a-message
```

Check for HTTP 200, `ok: true` and `operation: "guestbook.read-invitation/1"`.
If `state` is `open`, offer the returned `form` link and show `messageLimit`.
Use `mode` to distinguish a message from a postcard. For `paused`, `full` or
`closed`, `form` is null. Offer `collection` instead. Both paths are relative
to the Composer origin. Read again on the next request. The visitor chooses
whether to submit and the owner decides whether to publish.

A query string returns 400 and an unsupported method returns 405. A failed
read returns 503 to JSON callers. Check `error` for `missing_binding`,
`wrong_environment`, `contract_changed`, `unavailable` or `invalid_output`.
Stop the workflow on failure. Browser links fall back to the book.

[The receiver](../src/lib/guestbook-invitation.ts) calls the same
`readPublicInvitation` operation for the launcher, browser and API. It checks
one public resource against the pinned Guestbook declaration. A different
creator needs their own reviewed resource and binding. Keep that decision
out of caller input.

For a [recipe](https://github.com/loftwah/app-composer/issues/289), use this
GET as a read step and pass the chosen link to a person. The existing
launcher and JSON receiver already share the operation. A Whistle command
could expose the same link. Reserve an Agar adapter for an Oyster target
that needs one. Neither adapter would grant permission to submit or approve.

## What the catalogue leaves to the app

- It does not call the operation. A caller still uses the app's own HTTPS
  surface, rate limit and identity.
- It does not turn a guest invitation into authority. The guest code and owner
  approval remain app-issued.
- It does not install, deploy or publish anything.
- The other apps retain their individually reviewed catalogue entries.

## Adding or changing an operation

1. Verify the real endpoint against the app's own source and a live bounded
   request. Record the date.
2. Add or edit the entry; keep the operation name stable.
3. Run `node --test tests/app-capabilities.test.mjs` and `pnpm check:types`.
4. Publish through the normal release. The JSON is served with a short public
   cache and no credentials.

## Try a third provider with Linkarooie

The [Field Notes fixture](../tests/fixtures/field-notes/app.manifest.json)
lists a fictional bird sighting. Run these checks from Composer with a local
Linkarooie checkout containing the commit in `composition.lock.json`.

```sh
node --experimental-strip-types --test tests/miniapp-contract.test.mjs
node scripts/validate-app-manifest.mjs tests/fixtures/field-notes/app.manifest.json
node --experimental-strip-types scripts/check-provider-contract.mjs ../app-composer-showcase
```

The last check reads two reviewed files from the pinned Git commit. It checks
their hashes before loading them in a temporary directory. If either file
changes, review the source and the expected behaviour before changing its hash.
The fixture uses an in-memory binding and never publishes a card.

1. Declare `items:read` and a stable namespace. A separate operator configures
   the binding and HTTPS origin. A manifest alone grants no access.
2. Serve public items at `GET /api/items` and the current public record at
   `GET /api/items/:id`. Keep the ID stable across edits. Linkarooie stores
   the reference and looks up the current title, description, URL and image.
3. Withdraw the record or return 404. The next lookup drops the linked card.
   The test also checks standalone and mounted destinations, a changed image,
   a wrong namespace and an unavailable binding. Guestbook’s scoped resource
   selector stays specific to Guestbook.

Use the same operation description for the app manifest and catalogue.
An effect needs POST, a scoped caller, a named permit and boolean `true`
confirmation. The app still checks permission on the request. A read can
use POST for structured inputs and must declare boolean `false` confirmation.

Keep saved Init settings with their source references. If a configuration
changes meaning, retain the old export, review the new contract and map the
settings explicitly before exporting again. The checks exercise stale pins,
invalid choices and permission expansion. A new data version needs a reviewed
migration before promotion.

[Replay a Guestbook update and rollback](source-update-review.md#replay-a-guestbook-update-with-fictional-settings)
to check that a creator’s saved title, theme and invitation settings survive
both changes. If Playwright is installed outside the checkout, set
`PLAYWRIGHT_MODULE` to its module path for this test.

[Top Nine](top-nine-publication.md) separates a local editor from a public reader. A shared edition link permits a read while that edition remains published. The two owner operations describe interactive EmDash controls. Neither accepts agent tokens. An agent can prepare a draft for the owner to inspect locally. The person chooses the workspace, reviews exactly which fields and destinations to publish and confirms each change.
