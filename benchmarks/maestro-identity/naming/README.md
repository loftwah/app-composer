# Which name gets someone back to the right project?

Keep **Maestro by Loftwah** in search titles and **Maestro** in the compact header. The longer name led to the right project in four of five results, but on a 390 px phone it ran straight through the menu icon. [See the collision](observed/WebKit390-1.png) and [the current header](observed/WebKit390-0.png).

This 31 December 2026 UTC comparison for [#1771](https://github.com/loftwah/app-composer/issues/1771) tests a rival explanation. Perhaps any mention of Loftwah helps equally. Prefer the existing title if it ties the best direct result count. Keep the compact label only if it clears the nearest control at both phone widths.

| Label | Direct results in five | First direct | Gap at 320 px | Gap at 390 px | Gap at 1440 px |
| --- | ---: | ---: | ---: | ---: | ---: |
| Maestro | 0 | None | 23 | 63 | 452 |
| Maestro by Loftwah | 4 | 1 | −59 | −35 | 339 |
| App Composer | 0 | None | −21 | 11 | 398 |
| Loftwah Maestro | 4 | 1 | −38 | −10 | 372 |
| Loftwah Composer | 2 | 1 | −51 | −25 | 352 |

[Five unquoted English queries](sample.json) each used the first five web results in one pass with no location filter. Direct means either product host or the exact repository, including its issues. A profile, a mirror and an older portfolio page do not count. Rank one for Loftwah Composer was a mounted profile. The count alone overstates how helpful that result would be. The [20 December sample](../../../docs/evaluations/discovery-20261220.md) also favoured the full name over Maestro. Different results and an uncontrolled index prevent a causal claim about the title change.

[Maestro](https://maestro.dev/) already means automated testing to some developers. [UiPath Maestro](https://www.uipath.com/product/maestro) and [RunMaestro](https://runmaestro.ai/) overlap on orchestration. App Composer competes with [Joget](https://kb.joget.org/jw/web/userview/jdocs/docs/DX9/app-composer). Loftwah Maestro preserved the attribution and tied on direct results. Switching the word order would add a second spelling without an observed search gain.

## What a person might remember

We used the [existing bounded Clef comparison](../../../scripts/evaluate-composer-priorities.mjs) with the names forward and reversed. [Both responses](pair.json) chose App Composer for the software task, Loftwah Composer for creative fit and a distinctive recall cue, and Maestro for ease of pronunciation. App Composer occupied the middle position both times. The recall choices were close, with the leading option below 45% probability in both runs. A recognisable music word may be easy to say while still sending someone to the wrong product.

The two free-allocation checks preceded requests of 624 input tokens each. Response times were 195 and 320 ms. No bill was measured. The [earlier visual comparison](../README.md) changed winners on reversal. Neither result measures human memory. There were zero consented viewers available for this comparison. Human pronunciation, recall and wrong-product clicks remain unknown. Use the [existing wordmark decision](https://composer.loftwah.com/_emdash/admin/plugins/composer-decisions/review?id=maestro-brand-wordmark) for placement feedback. The [owner preference](https://github.com/loftwah/app-composer/issues/1771#issuecomment-7367438264) supports retaining the full form as a candidate. Any irreversible migration still requires Dean’s decision.

## Names already in use

For each row remove spaces and lowercase the label. We queried the [Verisign .com registry](https://rdap.verisign.com/com/v1/domain/maestro.com) and [GitHub user lookup](https://api.github.com/users/maestro) with that string. Maestro returned 200 on both. App Composer returned 200 for the domain and 404 on GitHub. The three names containing Loftwah returned 404 on both. A missing record does not guarantee registration or handle availability. Keep the [existing address](https://maestro.loftwah.com/). No purchase, reservation or account change.

[IP Australia quick search](https://search.ipaustralia.gov.au/trademarks/search/quick/result?q=MAESTRO) returned 320 rows for Maestro, including owner matches. The trade mark words filter showed 252. Each of the four other full labels returned zero in quick search. For software and services inspect classes 9 and 42, including [763993](https://search.ipaustralia.gov.au/trademarks/search/view/763993), which lists exclusions. For music and education inspect class 41, including [Mini Maestros](https://search.ipaustralia.gov.au/trademarks/search/view/786820). Canada’s [2223852](https://ised-isde.canada.ca/cipo/trademark-search/2223852) covers water meter software and services, while [1932906](https://ised-isde.canada.ca/cipo/trademark-search/1932906) includes networking software. The same word can cover very different work. This preliminary search cannot establish legal clearance, similarity or the right to use a name.

## Replay

Run `node benchmarks/maestro-identity/naming/replay.mjs` from the repository root. It reads only the saved evidence, rejects lookalike hosts and sibling repositories, checks the reversed options and verifies 15 capture sizes. With Playwright and its browsers installed, run `node benchmarks/maestro-identity/naming/capture.cjs output/naming` to repeat the mockups. Set PLAYWRIGHT_MODULE to the installed module path if necessary.

The [measurements](observed/layout.json) bracket each anonymous visit with the serving commit. We changed only the label in the browser. Chromium and WebKit used isolated sessions. A negative gap means the text crossed the nearest control’s left edge. Every page fit the viewport, including the seven overlapping cases. A page width check alone missed all seven.
