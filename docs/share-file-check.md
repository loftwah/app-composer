# Find a released copy

Open [Check release files](https://composer.loftwah.com/share/library/coverage) as the owner and download the release JSON. To compare one file, choose it on that page. To check several projects together, run this from App Composer with your own checkout paths.

```sh
umask 077
node scripts/share-project-report.mjs ~/Downloads/release.json \
  composer=. studio=../composer-media-studio > ~/first.json
node scripts/share-project-report.mjs ~/Downloads/release.json \
  --previous ~/first.json composer=. studio=../composer-media-studio > ~/next.json
```

Use a fresh output name each time. Keep both exports and reports private. Choose only authorised Git checkouts and keep the project names stable between runs. The report compares committed files under each public directory with the downloaded release. It skips symbolic links and local edits. It never uploads files or queries Studio storage.

Look up a filename or SHA-256 in the report. Each match keeps the project, release path and visible credits together. A listed copy elsewhere tells you where the same bytes appeared. Check the source and its rights before reusing it. The shared list identifies identical bytes across projects without combining their records.

A replaced file has different bytes at the same path. A possible move has matching bytes at a new path. Check the source history before accepting that link. Withdrawn matches have no release links. An unmatched file has no digest in this export. A remote file without a verified digest can still exist in storage.

If a checkout is inaccessible, restore access through its owner and run the check again. The next comparison uses the last successful scan. A missing checkout never counts as a withdrawal.
