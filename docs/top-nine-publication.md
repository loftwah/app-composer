# Publishing a Top Nine board

## Boundary chosen before implementation

[Top Nine](../src/miniapps/top-nine/app.manifest.json) remains independently usable. Its anonymous editor stores drafts on the device. Downloading a draft, opening a result fragment or making a PNG never creates a public record.

[The mini-app contract](https://github.com/loftwah/app-composer/issues/3) leaves host administration with the installed plugin. [Saved stacks](https://github.com/loftwah/app-composer/issues/114) already have workspace ownership, [sign-in](https://github.com/loftwah/app-composer/issues/257) already has Access and EmDash, and [Share](https://github.com/loftwah/app-composer/issues/477) already owns publication review. Keep this action inside the existing Publishing group. Use the browser session and require a current workspace owner, separate from agent access. [Identity Kit](https://github.com/loftwah/app-composer/issues/602) does not verify a handle typed in a board. Leave bylines and profiles out of this publication. [The existing sharing package](https://github.com/loftwah/app-composer/issues/1067) still serves people who want an image.

For [public boards](https://github.com/loftwah/app-composer/issues/1068), use one slot per workspace and owner in the existing D1 database. No new storage service, media bucket, membership or grant. Read a JSON file in the browser and show a preview of the exact bounded fields. Only an explicit confirmation submits a title, nine labels, rank setting, style and any deliberately selected public HTTPS pages. No private file, image, embed or answer history is submitted.

Each publish issues a new opaque address. Only its current revision can serve HTML and the preview PNG. Keep the previous board privately for correction. Unlist withdraws both public responses while retaining the owner's snapshot. Delete clears both copies and keeps a revision marker for stale retries. Membership loss or a disabled account closes public reads. No automatic expiry. The reader grants no edit rights. Make mine takes only the style and rank setting to a new local board. The recipient's saved draft stays separate.

A link can be forwarded. Mark public responses noindex and prevent caches and referrers. A downloaded or externally cached copy may outlive withdrawal. No visitor tracking, social posting, public gallery, ranking analytics or other quiz storage is part of this route.

## Owner workflow

1. In Top Nine, use Drafts → Download draft file. Keep the original device draft or private backup if you want to keep photos.
2. In EmDash, go to Publishing → Top Nine. Choose the owner workspace and open the downloaded JSON file. Review each title and optionally include the listed destinations. The browser drops query strings and fragments by excluding those links entirely.
3. Confirm the board, publish and open the reader. Use its address to share that edition. Download current edition exports the reviewed fields in a file that opens in the original editor. The PNG preview shortens long labels. The HTML and social description retain all nine labels, including scripts outside the preview font.
4. Review the previous edition to correct an update. You can unlist first if the current link should stop working immediately. Check destinations again before republishing. Delete removes both editions. If the browser loses a response, repeat the same action unchanged or reload to check the revision.

## Verification

Apply migration 0066 after 0065. Public reads require the same active, ungoverned workspace membership as writes. Suspension blocks the address while the account is disabled. Restoring the role or account can restore access. Membership deletion removes the slot. The review is tied to the actor, workspace and membership creation timestamp. Every change compares the stored revision. The last command digest supports repeat submissions without storing the command.

Use an isolated local EmDash fixture from [the admin journey](evidence/admin-journey-20261025/prepare-fixture.mjs) with its fictional owner signed in and local browser storage state in `state.json`. Give this fixture user owner membership in a new local workspace named Fictional board studio with ID `top-nine-fixture`. Never use a production session. Run the following with the fixture root and its localhost origin.

```sh
node --experimental-strip-types --test tests/top-nine-publication.test.mjs
node --experimental-strip-types tests/top-nine-publication.browser.mjs "$fixture" "$origin"
```

The browser run publishes fictional labels only in that fixture. It opens the reader without an account, decodes the PNG dimensions, downloads the edition, checks a recipient’s existing draft and verifies withdrawal of both HTML and PNG via GET and HEAD. External social caches and physical device behaviour require separate checks.
