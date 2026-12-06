# Generated website navigation

Generate a fresh website from the same [fictional starter brief](https://maestro.loftwah.com/benchmarks/astro-starter/brief.json). Use the ordinary initializer against an absent destination, install the frozen lockfile and run the static build. Both previews used Astro 7.4.11, pnpm 12.19.0 and Node 26.14.0. The baseline source was app-composer `a5be72a3cc6c4b893df006d63297e64ac2c02121`.

From Home, open Posts with Enter, then open **A first note**. The Posts link stays current on the article. On the old template, the navigation links had 20 px targets. All four controls on the revised template are at least 44 × 44 px. The navigation wraps with no horizontal overflow at 195, 390 and 1440 CSS pixels.

The regular treatment uses a 10 px blur inside the 248 × 54 px control group at 390 and 1440. Solid removes the blur and persists through navigation and reload. With JavaScript disabled and forced colours enabled, About opened from the opaque navigation. Static build samples were 763 ms before and 747 ms after.

| View | Before | After |
| --- | --- | --- |
| 390 px | [Article header](before-390.png) | [Article header](after-390.png) |
| 195 px | [Article header](before-195.png) | [Article header](after-195.png) |

The initializer copies the shared CSS and browser controller into the new site. All files serve from that site's origin. Existing sites have their own source. [Website starter](https://maestro.loftwah.com/init/website?example=astro-rehearsal#website-post-preview)
