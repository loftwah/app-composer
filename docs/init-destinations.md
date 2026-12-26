# Check a visitor book and a Linkarooie profile before release

Use this path for two owner-operated Workers with existing private connections. You can try the comparison in Init without signing in. The two files stay on your device. A match means the destinations agree. You still need to verify who owns them.

## Make two files

Keep one JSON file per app outside both checkouts. These fictional examples share a Cloudflare account and an admin site. Each has its own repository, Worker, custom domain and D1 database. The provider points back to the visitor book. Never include keys, personal records or passwords.

### guest.json

```json
{
  "version": 1,
  "app": "guestbook",
  "repository": "https://github.com/fictional/pier",
  "accountId": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "worker": "pier-guestbook",
  "publicOrigin": "https://guest.pier.test",
  "composerOrigin": "https://studio.pier.test",
  "database": {
    "name": "pier-records",
    "id": "12345678-1234-4234-8234-123456789abc"
  },
  "bucket": "pier-photos"
}

```

### links.json

```json
{
  "version": 1,
  "app": "showcase",
  "repository": "https://github.com/fictional/pier-links",
  "accountId": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "worker": "pier-profile",
  "publicOrigin": "https://links.pier.test",
  "composerOrigin": "https://studio.pier.test",
  "provider": {
    "worker": "pier-guestbook",
    "publicOrigin": "https://guest.pier.test"
  },
  "database": {
    "id": "c872435a-2cc0-4aae-a334-cddba03451cb",
    "name": "pier-links-db"
  }
}
```

## Check both before uploading either

1. In Composer run `node scripts/check-pair-targets.mjs /private/guest.json /private/links.json` or choose both files in Init. Replace the paths with your own.
2. Check the account, environment, domain ownership, storage and billing with the owner. Stop if a destination already holds someone else’s records. Keep previews and the upstream operator sites out of this release.
3. Start each fork at its reviewed source commit. Preserve the history and upstream manifest. Follow each app’s release instructions to configure the owned bindings, custom domain and public origin. Disable preview routes. Review the changes and verify the pushed main branches against the intended GitHub repositories.
4. In each clean checkout run `pnpm install --frozen-lockfile` and `node scripts/deploy.mjs --check-owner-target FILE`. Substitute the absolute path to that app’s file. Refresh the tracking refs first. This comparison cannot verify the remote account.
5. Verify each Worker’s existing private owner connection through the authorised admin. Guestbook connection metadata alone cannot establish access. Check Linkarooie’s server-side `SHOWCASE_OWNER_TOKEN` connection separately. If either needs first-time setup or rotation, stop here. The comparison cannot provision credentials.

## Release with owner approval

Run `pnpm run deploy --owner-target FILE` in Guestbook first, then Linkarooie. Each guard applies forward migrations before upload. Stop on failure. Check the live build revision, domain, sharing image and owner access for each app before continuing. Check that the profile links to the correct visitor book.

If interrupted, check the serving versions and migration status before retrying. The uploads are separate. If a release needs rollback, restore the previous compatible Worker version through the owner’s release controls. Preserve storage. If the previous version cannot read the migrated data, stop and prepare a forward fix.
