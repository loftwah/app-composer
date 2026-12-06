# Neutral Apps drawer in Guestbook and Linkarooie

Open [Guestbook](https://composer.loftwah.com/guestbook/) and [Linkarooie](https://composer.loftwah.com/showcase/). The final host is Composer `a159d3e48d4b735ea8a402da5313aa46483d26b5`, Worker `0fef13c2-1b7d-4e44-95e7-a9de24778595`. The [paired promotion](https://github.com/loftwah/app-composer/pull/2096) pinned Guestbook `ddd273e415a1611c44cfea5e4c342119ffb377d5` and Linkarooie `3ea549f076e13039ed0d311a298eb2b03ca3a2fb`. Each [Guestbook](https://guestbook.loftwah.com/build.json) and [Linkarooie](https://showcase.loftwah.com/build.json) standalone returned the exact same revision as its mount. The host build took 75.9 seconds after the [blueprint pin correction](https://github.com/loftwah/app-composer/pull/2113).

The baseline is the previous mounted Guestbook revision `fa26f2b4b7c9c1b7d18372c89664172d26eaa1bd` and Linkarooie revision `12fb0860f2029b0ecac1d8a5b446c7e2b2a7c2b6`. The images place each baseline on the left and its released view on the right. Each pair has the same Light mode, content, launcher state and viewport.

| Page               | 390 × 844                              | 1440 × 844                              |
| ------------------ | -------------------------------------- | --------------------------------------- |
| Guestbook reading  | [Compare](guestbook-390-page.webp)     | [Compare](guestbook-1440-page.webp)     |
| Guestbook Apps     | [Compare](guestbook-390-launcher.webp) | [Compare](guestbook-1440-launcher.webp) |
| Linkarooie reading | [Compare](showcase-390-page.webp)      | [Compare](showcase-1440-page.webp)      |
| Linkarooie Apps    | [Compare](showcase-390-launcher.webp)  | [Compare](showcase-1440-launcher.webp)  |

## Reproduce the action

1. Open either app, switch to Light, focus Apps and press Enter. Type an impossible query and hear or read the no-matches status. Type Paperwork and open its search result or press Escape to return focus to Apps.
2. In Guestbook, open [the fictional lighthouse postcard](https://composer.loftwah.com/guestbook/item/faf5889d-69f1-47d9-8e78-a51ac7218aa1). The 1200 × 900 image loads from the mounted detail. In Linkarooie, filter the actual collection for LoftwahFM and open [its released site](https://fm.loftwah.com/). Toggle Solid and reload to see the retained setting.

[Watch the 390 px replay](phone-replay.webm). Run `node replay.mjs current` and `node fallbacks.mjs` in a copy of this directory with Playwright and its Chromium and WebKit browsers installed. The recorded [before](before-results.json), [after](after-results.json) and [fallback](fallbacks.json) results preserve the original observations.

Apps stayed at least 44 px high and the search field at 50 px. Neither width had horizontal overflow. Text contrast was 14.93:1 on the white drawer and 13.33:1 on the neutral grey search field. The darker orange focus colour measured 4.94:1 on white and 4.41:1 on the field. Chromium forced colours used the system border. WebKit and Chromium both replayed initial close-button focus, Escape and restored trigger focus with reduced motion at 390 px. These are browser viewport results.

Keyboard-to-visible-drawer samples were 25–26 ms before and 24–29 ms after, measured from key dispatch through the visible dialog probe on this test host. These timings describe this interaction and sample, with no field performance claim.
