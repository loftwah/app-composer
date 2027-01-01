# Field Notes after a lost reply

1 January 2027 UTC · [Frozen task](cases/wpsf-brief.md) · [Protocol](wordpress-studio-spacefast.md) · [Benchmarks Studio](https://maestro.loftwah.com/benchmarks/suites#wpsf-01)

After the title changed, we disconnected the client. On return, WordPress showed the corrected page. Composer showed one pending correction, even when the second client submitted the same request again. Check **what came back** before you retry. A proposal still needs review. Changing an option in WordPress Studio can change a running local site immediately.

Keep Composer's proposal and review path. Make the saved request and the last verified release easy to distinguish. This comparison found no basis for choosing a faster publisher or changing the deployment platform.

## Three attempts per task

All numbers below are elapsed milliseconds. Each row has its own start and finish. The local controls ran concurrently. Adding those times would count the same seconds twice. The two systems did different work. Compare outcomes within a row.

| Task | First | Second | Third | Median and range | What we saw |
| --- | ---: | ---: | ---: | --- | --- |
| C01 Studio edit | 572 | 585 | 498 | 572 (498–585) | Discovered the local site over MCP, read and changed its title, disconnected. |
| C01 Studio return | 949 | 933 | 667 | 933 (667–949) | Chrome showed Field Notes and the original post. A second MCP client read Field Notes. Reset the title between runs. |
| C01 Composer | 1065 | 1051 | 1515 | 1065 (1051–1515) | Two clients and server processes, one scoped proposal for the title. Revocation denied further use. |
| C03 Studio chat | 572 | 612 | 553 | 572 (553–612) | Blocked at Connect a provider. No generation or provider connection. |
| C03 Studio manual alternative | 1155 | 1218 | 1187 | 1187 (1155–1218) | MCP updated five details on each local page. Reopened at 390 and 1280, verified both labels, body, padding, type and edge. |
| C03 Composer | 212 | 208 | 418 | 212 (208–418) | Four tests saved and reopened the original feedback, checked five changes and denied incorrect scopes. |
| C05 Studio | 971 | 717 | 748 | 748 (717–971) | Opened Publish, checked connected destinations and Spacefast identity. All three attempts stopped before upload. |
| C05 Studio static export | 3047 | 2587 | 3596 | 3047 (2587–3596) | Eleven HTML pages each time. All three corrected pages retained their article text. |
| C05 Composer environment | 4176 | 4019 | 3932 | 4019 (3932–4176) | Agent, GitHub, Cloudflare and HTTPS checks succeeded. No deployment operation or dedicated Field Notes host. |
| C05 Composer target controls | 5806 | 6570 | 7079 | 6570 (5806–7079) | Five local checks with simulated provider responses, including a changed serving version and preservation of the last receipt. |

C01 established two separate local clients of the same MCP SDK. It leaves cross-vendor client compatibility open. C03's manual fallback used direct WordPress content edits. It establishes neither Studio Code annotation parity nor independent design preference. The [earlier Composer interaction](https://github.com/loftwah/app-composer/issues/1009#issuecomment-8139757830) selected the wrong heading once, kept that request, then corrected five details. The mark, palette, skin, heading and original version survived. The picker, review, brand contract, database handler and review test sources match that revision. This run also exercised the current picker on an isolated local screen. A title click returned geometry without its text. Navigation, resize, a changed revision, a canvas and Escape each returned no selection.

C05 is **blocked**. The Studio Publish screen required connection. The MCP list returned no connected remote site. Spacefast 0.20.0 returned `auth_required` from `sf whoami --json`. The [Spacefast CLI](https://spacefast.com/docs/cli/reference/) documents that command. No matched static Spacefast space, eligible editable WordPress host or dynamic Spacefast target was available. The Composer environment check ran inside an existing checkout. Its verified status could describe the enclosing project. Never infer a new site's ownership from that status. No matching live release, second publication, claim, revocation, time to live or hosted cost was measured.

## Repeat locally

Use [a69fefbf](https://github.com/loftwah/app-composer/commit/a69fefbfc2ef6020cd3847d917ea69cec199f745) for the [first run](../results/wpsf-01.json). Use the current checkout for the browser test. Set up the repository with its frozen lockfile. The release controls use temporary Git repositories. Run the command three times with different output filenames.

```sh
node benchmarks/runner.mjs --suites benchmarks/cloudflare-composition --suite WPSF-01 > field-notes.json
node --test tests/agent-grants.test.mjs tests/brand-preview-review.test.mjs tests/readiness-target.test.mjs
mkdir -p output
node_modules/.pnpm/esbuild@0.28.2/node_modules/esbuild/bin/esbuild src/plugins/brand-preview-picker.ts --bundle --global-name=Picker --platform=browser --outfile=output/picker.js
node tests/wpsf-picker.browser.mjs output/picker.js
```

In [Benchmarks Studio](https://maestro.loftwah.com/benchmarks/suites#wpsf-01), download Composer’s local result. Choose **Compare another run**, open the download and keep it in the browser. Reload, reopen it, select your new result and compare. Check the source, time, changes and blocked rows. A local pass never changes the provider trial above.

For the independent [WordPress Studio CLI](https://wordpress.studio/docs/cli/) use a disposable short home directory and project-local `wp-studio@2.7.1` and `spacefast@0.20.0`. Keep user accounts and production credentials out. Turn off Studio telemetry. Create Field Notse with WordPress 7.1 (resolved to 7.1.5), SQLite, PHP 8.4, site-directory file access and no browser launch. Verify the exact site with `site_list` on `studio mcp`. Use `wp_cli` to read `option get blogname`, set it with `option update blogname "Field Notes"`, then reconnect and reread. Restore the starting title. Inspect the local `studio ui` chat and Publish controls. Check `site_connected_remote_sites` and the existing Spacefast identity before any proposed transfer.

For the direct fallback create a local Workflows page with a left border and two labels. Use the [brief](cases/wpsf-brief.md) and replace the following block once with the corrected labels, padding 24px, type 18px and border 1px. Check each computed value and the exact paragraph before and after. Use `studio export-static` with an empty destination each time. Stop the site and UI. Both listeners were closed after these trials.

```html
<div id="proof" style="padding:16px;font-size:16px;border-left:4px solid #16547e"><strong>Field Notse</strong><p id="article-copy">Keep the article.</p><small>Preveiw</small></div>
```

## Conditions, failures and next owners

Apple Silicon, macOS 26.6.2, Node 26.15.1 for the runner, Chrome 159 and WebKit 27.2 for the results page. Studio used Chrome on loopback. Local processes and browser actions included their waits. Active human minutes and separate wait times were unmeasured. No paid inference, new access, external upload or metered build was requested. The trial made no direct model or AI Gateway calls. Local hardware cost, account charges and build-agent consumption remain unknown. No hosted region or human rating applies. Source the controls from Git and keep raw logs, temporary accounts and browser captures local. The task SHA-256 is `08c110100fb58a78b2cdee093038f2e511fe8157309b5f89aee4499f3beb62e3`.

The project-local package install took 25 seconds. Studio refused the patch selector 7.1.3 after 3 seconds. Site setup then hit a daemon timeout after 45 seconds. A shorter isolated home and 7.1 succeeded in 25 seconds. A concurrent PHP check ran before download finished. The first edit survived a missing one-time onboarding button. A malformed reset command left the corrected title in place, and a quoting error prevented the next attempt. Resetting through MCP restored the starting state. WordPress inserted an empty paragraph before the article. Selecting the paragraph by ID fixed the comparison. Page setup and initial browser checks took 1176, 1435 and 1106 ms. The initial picker viewport was rejected. Setting the requested 390 × 844 reproduced the selection. The results-page check first expected different capitalisation.

- [Agent connections #311](https://github.com/loftwah/app-composer/issues/311) and [bridge #597](https://github.com/loftwah/app-composer/issues/597) retain cross-host resume, grant and revocation testing with independently supported clients.
- [Feedback #1009](https://github.com/loftwah/app-composer/issues/1009) retains visual feedback with an authorised model, independent human judgement and work beyond the six native settings. No general website editor is implied.
- [Execution #935](https://github.com/loftwah/app-composer/issues/935) and [delivery #319](https://github.com/loftwah/app-composer/issues/319) retain the matched live trials. Start with the exact static export and an authorised space. Confirm visibility, current and old links, expiry, claim, rollback and a second change. Keep editable CMS and dynamic app data separate. Do not put private files on an anonymous drop.
- The [remaining protocol](wordpress-studio-spacefast.md) assigns design and extension to #446 and #353, editor access to #198, reconciliation to #310 and recovery to #9. C02, C04, C06 and C07 remain unrun in this comparison. Migration and inference remain optional. The original six journeys and nine profiles have unchanged denominators.
