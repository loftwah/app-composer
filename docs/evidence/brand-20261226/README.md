# App Composer at thumbnail size

26 December 2026 · [Brand brief](https://github.com/loftwah/app-composer/issues/28) · [Masters and export steps](../../assets/brand/PROVENANCE.md) · [Space Grotesk licence](../../../public/brand/OFL-Space-Grotesk.txt)

## Which card belongs in the portfolio?

The machinery on the old card reads as a factory. At 300 pixels, the tiny crop beside the name loses the connection to the illustration. The orange card puts the same joining arrow on the card and the icon. The ownership line still reads between Bubbles and LoftwahFM. The small technical footer needs the larger view.

[Full size, 1200 × 630 per card](pair1200.jpg) · [600 × 315 per card](pair600.jpg)

![At 300 pixels each, the old cream and grey factory card sits between Bubbles and LoftwahFM above the orange replacement in the same position.](context.jpg)

The comparison uses the [old card](../../../public/brand/share-composer-20261018.jpg) and the three Woodhouse share images. The actual [portfolio tile](tile.jpg), [project](https://woodhouse.loftwah.com/projects/app-composer), [sharing page](https://woodhouse.loftwah.com/share/app-composer/) and [download](https://woodhouse.loftwah.com/api/share-image?project=app-composer) agree with the [product JPEG](../../../public/brand/campaign/product-og-20261022b.jpg). The download and source have the same SHA-256 digest, `0ed47d3fea0628308dec42db8e294bd462c1d82b9092905a5b207df61b31afad`.

## From a tab to an installed app

![Four rows compare square and rounded marks on white and charcoal. The last two columns show the install and extension icons.](icons.png)

Open the image at its original size. Each row shows the old crop and the replacement at 16, 32, 48 and 96 pixels. At 16 the two white blocks stay separate and the arrow still cuts through the larger block. The circular mask leaves space around all three. The last two columns display the 512-pixel maskable asset and the 128-pixel extension icon at 96 pixels.

The live manifest, install icons, touch icon, favicons and Maestro SVG matched the repository bytes. The App Composer return mark on standalone and mounted Guestbook and Showcase matched the same 96-pixel export. The platform’s own launcher and Maestro header use the blue version. In each independent app, opening Apps and selecting the orange mark returned to Maestro.

## Starting with an agent

![Phone views of Maestro, Get Ready, the opened first-agent guide and Init.](path.jpg)

From [Maestro](https://maestro.loftwah.com/), **Set up my first app** opened Get Ready. **Set up my first agent** opened the computer setup instructions. The phone can prepare the request. This check covers navigation and leaves the [unaided newcomer trial](https://github.com/loftwah/app-composer/issues/425) separate.

![Guestbook, Linkarooie, Hello and the published Fictional Trail Notes stack on a phone viewport.](apps.jpg)

[Desktop views](appsdesk.jpg) · [Published example](https://composer.loftwah.com/s/fictional-trail-notes). Chromium viewports were 390 × 844 and 1366 × 820. These are browser captures.

## One file changes the greeting

![Hello changes from a dark greeting to a light invitation to the fictional West Pier Sketch Club.](demo.jpg)

The [Hello worker](https://github.com/loftwah/app-composer-hello/blob/37a938853702f4ec9421744b9a6fc12ec6c2f3d7/src/worker.ts) ran locally twice. The second run replaced only [config.json](https://github.com/loftwah/app-composer-hello/blob/37a938853702f4ec9421744b9a6fc12ec6c2f3d7/config.json).

```json
{
  "title": "West Pier Sketch Club",
  "intro": "Bring a pencil to the pier on Saturday. Meet by the clock at ten.",
  "theme": "daylight"
}
```

The heading changed from “Hello from Loftwah.” to “West Pier Sketch Club”. The document, Open Graph and Twitter titles changed with it and kept the App Composer suffix. All three descriptions matched the new introduction. The theme changed from dark to light. Hello kept its own illustration and icon.

## Public sharing

![The first row shows Maestro, Get Ready, Init and Trail Notes. The second shows Here / there, Linkarooie, Hello and App Composer.](social.jpg)

All eight images loaded signed out at 1200 × 630. Maestro and Trail Notes served PNGs and the others served JPEGs. Each page supplied the same title, description, image URL and image description to Open Graph and Twitter. The Get Ready image included “With AI agents on Cloudflare.” but its description left that line out. The accompanying change restores it for Get Ready and its guide. These checks cover the public pages and files. Social networks may cache older previews.
