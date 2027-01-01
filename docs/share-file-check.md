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

### Compare artwork with a release manifest

For Guestbook, Hello, Carry / forward, Link Check and Linkarooie, the installed
comparison adds private counts under each project’s `artwork` field. It checks
the recorded path and SHA-256 at the same Git revision, plus file size where
recorded. `masters` counts verified originals within `matched`. `unmatchedPaths`
counts files verified by the app whose bytes have no match in the Share release.

A compressed image can look the same and still count as `changed`. Check the
export history before editing the original record. `excluded` covers formats
outside the media scan, including fonts. `rejected` covers invalid, ambiguous
or restricted records. These counts do not register any files for reuse.

### Check LDraw’s catalogue

Add `app-composer-ldraw=../app-composer-ldraw` to the project command above.
The installed check below uses `ldraw=../app-composer-ldraw`. Both add private
counts under the project’s `ldraw` field. The check reads LDraw’s catalogue
at the same Git revision as its public files. It verifies artwork, drawings
and previews against their recorded digests. It counts thumbnails by path
because the catalogue has no separate digest for them.

`sourceMatches` counts artwork records whose original digest appears in the
current listed or unlisted release. `unmatchedPaths` counts catalogue files
that still lack an exact release match. Neither changes visibility or grants
reuse. Check `rejected` for records that failed validation or access checks.
An unavailable catalogue leaves the regular file comparison intact.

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

## Compare a project report in the browser

Open [Release files](https://maestro.loftwah.com/share/library/coverage) and choose **Compare a project report**. Select the JSON from either command above or the [Studio archive check](https://github.com/loftwah/composer-media-studio/blob/main/docs/portable-project.md). Search by filename, title or SHA-256. Choose **Identical files** to find copies, then open **Source and matches** for their revision and credits. Close the report to clear the comparison.

The browser reads the report locally and checks its hashes against the current owner release list. An older report can still identify a file. Its saved links and visibility are ignored. Hidden-only matches have no release links. If a scan was unavailable, repeat it when the checkout is accessible. A missing match says nothing about unscanned originals.

After a verified Composer deployment, the releasing checkout keeps a private copy of the release list at `.release/share/<commit>.json`. You can supply that file instead of downloading the same revision. Keep it out of the public tree.

Choose **Removed from source** in **Match** to check paths missing since an earlier scan. Open **Check for matching files** to find the same bytes under another name in the same project. The list includes paths still missing from older comparisons. A missing path does not tell you whether a public copy was withdrawn. Use **Hidden from gallery** to check the current Share listing separately.

If you replaced a poster without changing its name, choose **Replaced at same path**. Open **Source and matches** to compare the current and earlier Git revisions and SHA-256 values. Search by either digest. The report shows where the earlier bytes still appear in that project and checks their status against today’s release. A hidden gallery entry and a missing local copy are separate findings.

Use `--previous` with the last successful scan you want to compare. Keep that baseline to repeat the comparison. Reports made before this feature can serve as baselines, but you need a fresh comparison to see earlier digests.

## Compare two release exports

Choose **Compare a project report** and open an earlier release JSON. Select **Newly hidden** to see which project paths left the gallery. Open **Compare revisions** to check both fingerprints and find other copies of the earlier bytes in that project. **No longer recorded** means the path is absent from the current inventory. Check the destination separately before treating it as withdrawn.

An agent can compare the same exports offline. Supply the earlier one first.

```sh
node scripts/share-release-changes.mjs ~/Downloads/earlier.json ~/Downloads/current.json
```

The comparison groups changes by project and path. A file can change both status and contents. Unchanged digests and status do not establish that credits, permissions or remote contents stayed the same. Keep the output private.

## Check served watch files

To find out whether a film, poster or caption still matches its release, run this in a clean App Composer checkout at the served commit. Choose one project ID from the release JSON. Owners and local agents use the same command.

```sh
umask 077
node --experimental-strip-types scripts/share-watch-report.mjs composer-media-studio > ~/watch-first.json
node --experimental-strip-types scripts/share-watch-report.mjs composer-media-studio \
  --previous ~/watch-first.json > ~/watch-next.json
```

Open **Compare a project report** in [Release files](https://composer.loftwah.com/share/library/coverage). Choose the second file and filter by **Changed since last check**. Expand **Compare fingerprints and credits** for the earlier and served SHA-256, the expected digest when available and the current credits. The browser reads the report locally. It uses the current release to check gallery visibility and ignores credits and links saved in a report.

The command checks Composer’s build before and after reading public watch routes. It reads only routes in the checkout’s watch registry with a visible Share use or a committed public file. A hidden entry or a path from an earlier report cannot add a destination. The check streams up to 128 MiB per file and 256 MiB per project, with a 64-route limit and a 90-second media budget. It saves no media and uses no login.

In the JSON, inspect `findings`. A match compares the served bytes with the committed public file or a declared release digest. Without an expected digest, `observed` gives you a baseline. A later replacement can show up even when the filename stays the same. `copies` lists other routes that served the same bytes during the check. `gitCopies` lists matching committed files whose delivery was outside that check. A match says nothing about reuse rights.

Exit code 2 means a file changed, was missing or could not be checked. Keep that report. A retry with `--previous` retains the last successful fingerprint. A hidden listing and a route returning 404 are separate findings. Neither proves deletion from storage. If the build changed during the check, keep the earlier report and retry from the new release checkout. This check excludes private originals and bucket objects outside the selected routes.

### Compare a private Composer bucket listing

From the clean release checkout, run the following with a private JSON array from the Composer media bucket. Each object needs its key, byte size and opaque etag. Combine pages from the same inventory once. Keep the listing and report outside public folders.

```sh
node scripts/share-watch-report.mjs --bucket "$HOME/private/composer-objects.json"
```

The command works offline. Each project total covers eligible watch references with a nonempty object. The download count uses the same sizes and validators as the serving route, including parts shared across downloads. Exit code 2 means some references remain unconfirmed. A partial listing can cause this. Objects outside these two registries may belong to other features. Leave them in place. A key or validator match cannot establish a content digest, credit or permission to reuse the file.

### Check one Studio project without sharing its file names

Open the project in Studio. In **Library**, expand **Storage health** and choose **Download JSON**. Keep this private file on your device. In [Release files](https://composer.loftwah.com/share/library/coverage), expand **Compare a project report** and choose the JSON file.

The comparison counts saved records with a matching digest in the current Share listings. Missing objects, size differences and unchecked records are counted separately. Studio checks up to 1,000 files. On a larger project the comparison marks the rest as unchecked. A digest in the report describes what Studio recorded when it saved the file. Studio checks access and reads the original again before reuse. No file names, project IDs or links appear in this comparison. Choose **Close report** to clear the counts.
