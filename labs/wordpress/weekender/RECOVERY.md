# What a database restore missed

20 December 2026 · [Local rehearsal](README.md#restore-the-fictional-source-into-a-second-local-project) · [Redacted observations](recovery-results.json) · [Lab issue](https://github.com/loftwah/app-composer/issues/166)

The WordPress database listed three attachments after restoration. All three files were still missing. The inventory caught the first unavailable attachment. Restoring the uploads and publisher theme made every attachment match the original bytes.

The rehearsal used OrbStack on Apple silicon, WordPress 7.1.3, PHP 8.3.35, MariaDB 11.4.8 and WP-CLI 2.12.0. The source and readers used separate loopback addresses. The recorded repository revision identifies the base checkout. The recovery commands were under development during these runs.

| Observation | First restore | After the late edit |
| --- | --- | --- |
| SQL bytes | 81,265 | 83,527 |
| Compressed uploads and theme | 642,122 bytes | Same bytes and SHA-256 |
| Public posts and pages | 4 posts, 3 pages | 4 posts, 4 pages |
| Draft, private, pending and scheduled | 4 real 404s | 4 real 404s |
| Media, comments, categories and tags | 3, 2, 4, 3 | 3, 2, 4, 3 |
| Reader checks after stopping the source | 14 passed | 15 passed |

Between runs the companion command added a fictional market page. The retime command changed its opening time. The stale export failed the page comparison. A new snapshot and a fresh recovery project brought back “Market opens Saturday at six”. The original port then refused connections. Fresh Chromium at 1440 and WebKit at 390 opened both restored homepages, the first article and the revised market page. No page overflow or off-origin resource requests appeared. All four registered projects, including the rejected attempt, reported successful teardown and directory removal.

## Independent destination

The original lab manifest expected Astro 7.4.2 while its overlay supplied 7.4.14. That stopped creation. The overlay also lacked the cf dependency used by the current generated configuration. The lab now checks the recipe itself and copies only publisher assets and source on top. A clean destination installed 717 packages with the frozen lockfile, passed the generated checks and four tests, and started EmDash 1.5.0 on Astro 7.5.1. A first five-second request timed out during type generation. The warm request returned 200. The empty publisher opened at both widths after source shutdown. No owner, content or media import was performed.

This test used no customer material, public tunnel or hosted target. It gives no edge-performance comparison. Remote media import, resumed partial imports, independent hosted recovery, routing changes and cutover remain unverified.
