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

## Check the builds visitors can reach

An editor may have the next release on disk. To find the files in the installed version, download a current [release export](https://maestro.loftwah.com/share/library/coverage?download=1) as the owner. From an App Composer checkout, choose the [map IDs](https://maestro.loftwah.com/agent.md) and local repositories you want to compare.

```sh
umask 077
node --experimental-strip-types scripts/share-installed-report.mjs \
  ~/Downloads/release.json spin=. showcase=../app-composer-showcase \
  > ~/installed-first.json
```

This command reads public build records at the addresses in Project Map. The export, paths and report stay on your computer. The comparison reads committed public files only. It checks the Composer build before and after the scan. If the export is stale or a mounted copy disagrees with its installation, keep your earlier report and check the build records before retrying.

Look in `destinations` for the observed revisions. Spin and Top Nine share one Composer tree. Linkarooie and Guestbook each have a standalone address and a mounted address. When the revisions agree, the report counts that source tree once. A separate mounted revision has its own row ending in `-mounted`. Counts describe source paths. A matching digest proves neither public access nor permission to reuse the work.

For a comparison, add `--previous ~/installed-first.json` immediately after the export name and choose a new output file. Exit code 2 means a selected checkout or commit was unavailable. The incomplete report keeps the previous file identities so you can retry after restoring access. An unavailable source does not count as a removal.
