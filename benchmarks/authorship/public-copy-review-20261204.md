# What Pangram found on our public pages

4 December 2026 AEDT. Pangram 4.1 labelled 156 of 164 published text samples AI, 5 Mixed and 3 Human. Those samples came from 139 public URLs. The URL inventory also lists 36 that produced no score. We used US$60.65 in existing API credits across the inventory and the six paired comparisons. [Per-input results and excluded URLs](public-copy-review-20261204.csv)

Pangram's public reply to the [authorship article](https://composer.loftwah.com/share/authorship-research) showed 80% AI detected. Its reply said it shortened the page to 2,500 words, and the screenshot preview starts with navigation. For our comparison we sent the article body alone before and after an edit. Pangram labelled both versions AI.

## What changed

The homepage now opens with a guestbook and a Hello page people can try. The founder story starts with Dean's record-store work. Get Ready and the first-app guides put the first live greeting up front. The authorship article tells readers what went into each experiment and leaves the film, original findings and evidence downloads available. Discover also received a shorter introduction. Its original prose extract was too short for the paired scan.

| Page | Words before → after | Pangram AI share before → after | Clef preferred for publication | Clef preferred for naturalness | Clef preferred for specificity |
| --- | ---: | ---: | --- | --- | --- |
| Maestro homepage | 325 → 347 | 100.0% → 100.0% | after / before | after / before | after / before |
| Founder story | 561 → 464 | 100.0% → 100.0% | before / before | after / before | after / before |
| First-app tutorial | 3,788 → 3,786 | 100.0% → 100.0% | before / after | after / before | after / after |
| Get Ready | 382 → 376 | 100.0% → 100.0% | before / before | before / before | after / before |
| First-app guide | 126 → 134 | 100.0% → 100.0% | after / before | after / before | after / before |
| Authorship article body | 1,756 → 1,571 | 100.0% → 100.0% | before / before | after / before | after / before |

Clef Flash saw only the copy and the editorial questions. Each pair ran in both orders, with the Pangram scores withheld. Each cell gives the original-first vote followed by the revised-first vote. Clef changed its publication vote with order on three of six pages, and chose the original in both orders on the other three. It chose the revised tutorial for specificity in both orders and saw no material change in meaning on any pair. These were model judgments. We still need readers to assess the copy.

## What went into the scans

- We started with the signed-out Composer sitemap and added the Maestro front door, the founder story and selected first-party portfolio pages from the project inventory. Smaller project sites contributed eligible pages from their sitemaps. Woodhouse, LoftwahFM and other projects with large or missing sitemaps contributed selected pages. This is a crawl of published web copy, with portfolio sampling. It omits social profiles, download text, audio and video, account surfaces and live publication feeds.
- We took prose blocks from the main page, leaving out navigation, forms, code, collapsed panels, tables and media. For the authorship article we used the body from its first heading to its last paragraph and excluded the new audit note. Long inputs in the crawl were split at paragraph or heading boundaries. The six pairs used the extracted prose from each page as a single input. Rows below the local 55-word floor, unavailable pages and non-HTML results are listed in the CSV. Some public app screens have very little server-rendered prose.
- The baseline Composer and Maestro pages were served by source `73c252e67562563954c36dae5bc39e9304c00891`. The edited texts came from a local render of the revision accompanying this report. SHA-256 values identify the UTF-8 text submitted to Pangram. Fractions and labels are the API outputs. The displayed percentages use rounding. A page split into multiple inputs contributes multiple labels.
- The edits were frozen before the paired scores came back. AI helped write the revised copy. Pangram's percentage describes its classification of the submitted strings. A lower percentage does not establish who did the writing.
