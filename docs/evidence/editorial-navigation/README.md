# Maestro article and job navigation

## Find the Depot article

[Search for Depot Agent](https://maestro.loftwah.com/articles?q=Depot+Agent) · [Go straight to the article chapter](https://maestro.loftwah.com/articles/depot-agent-feedback-loop#four-deliveries) · [Open the Academy exercise](https://maestro.loftwah.com/depot-academy/linkarooie#ci)

[Keyboard replay at 390 CSS px](depot-academy-keyboard-390.webm) · [Phone before](before-index-390.png) · [Phone after](after-index-390.png) · [Phone search result](after-depot-search-390.png) · [Desktop before](before-index-1440.png) · [Desktop after](after-index-1440.png)

Enter a misspelt query, choose Clear and return focus to the search input. Find the real article by its title or its Depot topic, open it, and return to the same query. Choose Solid and reload. All 14 original links remain available with JavaScript disabled. At 320, 390 and 1440 CSS px, controls measured at least 44 px and the document did not overflow. Chromium used 10 px blur, and both the explicit Solid setting and forced colours removed it. WebKit used the opaque fallback and preserved the same actions.

The unfiltered index at 390 requested 9 covers by page load and transferred 851,490 bytes, down from 14 and 1,621,747 bytes in a cold context. At 320 and 1440 the released run requested 10 and 13 covers respectively. Search took 9–12 ms in Chromium and 10–14 ms in WebKit from filling the input to observing the result count. These are individual browser samples. [Exact measurements and all 14 published edition URLs](article-after.json) · [Baseline](article-before.json) · [Chromium](article-search.json) · [WebKit](webkit-search.json)

Twelve Markdown editions and the Maestro tour share `Article.astro`. The DOOM feature maintains its own reading layout. All fourteen opened with HTTP 200 and no horizontal overflow at 390 CSS px. The chapter rail is applied to the two editions that declare chapters. The separate [film and print evidence](https://github.com/loftwah/app-composer/issues/2029#issuecomment-7451782926) covers the tiny film article. The Writing Desk and Decisions remain signed-in surfaces.

Article index and search shipped through [#2103](https://github.com/loftwah/app-composer/pull/2103) and [#2105](https://github.com/loftwah/app-composer/pull/2105), source `cd59ee8ffefa8fd1a673bdffcffe5eb6d8bf313c`, Worker `cdbf07b9-a1b4-4f6c-baac-32213c2f0355`. The integrated guard took 69.7 seconds and six focused article checks passed.

## Choose a real job

[Build or change an app](https://maestro.loftwah.com/jobs/first-app) · [Draw an editable diagram](https://maestro.loftwah.com/jobs/diagram) · [Live LDraw editor](https://ldraw.loftwah.com/)

[Phone before](before-diagram-390.png) · [First release](first-release-diagram-390.png) · [Final light](released-diagram-390-light.png) · [Final dark](released-diagram-390-dark.png)

The keyboard selected Draw an editable diagram, entered the actual LDraw editor, returned to the selected job, then recovered a missing job at HTTP 404 back to the Choose a job index. All ten links still navigate. The selected link retains its page announcement, contrast and selection marker over the surface. Solid persists and forced colours retain the current-page marker. The final chooser is 316 px tall at 390, down from 392 px before and 416 px on the first rollout. It is 334 px at 320, down from 505 px. Link targets measure at least 48 px and stayed within the page. Opening the real editor took 422–510 ms in the updated Chromium samples.

The selected text measured 13.72:1 in light and 13.81:1 in dark. The orange marker measured 4.41:1 and 4.85:1. The original orange selected text measured 4.41:1 in light, which failed the 4.5:1 threshold. [Exact colour measurements](contrast.json) · [Baseline geometry](jobs-before.json) · [Released geometry](jobs-after.json)

The compact navigation shipped through [#2102](https://github.com/loftwah/app-composer/pull/2102) and [#2104](https://github.com/loftwah/app-composer/pull/2104). The contrast fix shipped in [#2106](https://github.com/loftwah/app-composer/pull/2106), source `c693cbc76ab0ef47093ad3731480566b082aae98`, Worker `b71776d0-2ae8-40c8-8e6f-b95300f3e872`. The integrated guard took 71.1 seconds and seven focused discovery checks passed.
