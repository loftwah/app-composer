# One Solid choice throughout Here / there

20 December 2026 · [Guestbook #49](https://github.com/loftwah/app-composer-guestbook/issues/49) · [source change](https://github.com/loftwah/app-composer-guestbook/compare/afc2098...384a1b2) · [mounted release](https://github.com/loftwah/app-composer/commit/fa204be1)

Previously, the choice appeared inside Preview only. It could change the layout as well as the controls. Now either button updates the same preference. Open [the wall](https://guestbook.loftwah.com/), choose Solid and follow Leave a message. Expand the preview. Both buttons show the choice. Turning it off keeps the layout. [Watch the phone replay](control.mp4).

| View | Before | After |
| --- | --- | --- |
| Standalone, 390 px | [Wall](before-390-0entry.png) | [Wall](live-390-0entry.png) |
| [Maestro](https://maestro.loftwah.com/guestbook/), 1440 px | [Wall](before-1440-2entry.png) | [Wall](mounted-1440-2entry.png) |
| [Composer](https://composer.loftwah.com/guestbook/), 390 px | Same old source | [Wall](mounted-390-1entry.png) · [Solid form](mounted-390-1form.png) |
| Forced colours, 320 px | System palette | [Form](mounted-320-2forced.png) |

## What the controls cover

| Surface | Treatment and check |
| --- | --- |
| Wall, empty collection, examples, gallery search and detail | The brand keeps the owner’s title. Search and navigation sit on a neutral surface. A missing search result recovered after clearing. Opening the lighthouse reached the same item before and after. Pictures, captions and original files stay opaque. |
| Apps, theme, sharing and return links | Desktop keyboard and phone-sized touch. Apps returned focus after Escape. Theme and Solid operate independently. The launcher and copy fallback keep their own opaque content. Native sharing depends on the device. No external post. |
| Message, photo picker, description, alias, copy, framing, position, preview, download and removal | The preview and send controls use a 92% surface when the browser reports support and no contrary preference. Inputs, image, consent and live status remain solid. A second driver used an owned image on all three origins. Removing it cleared the file and retained the message. Both 1200 × 900 exports decoded and differed. |
| Code, consent, sending, pending and errors | Local fictional records. Wrong code returned 403 and focused status with text retained. Correction returned 201 pending. The receipt held focus. Ambiguous sends, limits and duplicate prevention also have source tests. |
| Independent sign-in, configuration, upload, review filter, moderation, permanent removal, logout and metadata | Form fields and review labels remain opaque. Review actions follow Solid. A separate operator cancelled removal, published and hid a pending contribution. Review focus returned after each reload. Detail and media each returned 404, 200, 404. Configuration, export and permission checks use isolated tests. |
| Invitations, message-only entries, closed, full and private enquiry paths | Shared navigation and return controls. Keep form fields, availability and owner-only capacity information legible on opaque surfaces. Resource tests cover eligibility and limits. These paths do not give the visitor moderation rights. |
| Hosted owner destination | Signed-in Chrome followed the live owner redirect to the correct EmDash selection. Two fictional example cards, review, feature, appearance and guest-code settings were visible. Writes used isolated browser contexts and local SQLite with an in-memory media adapter. WebKit’s route adapter supplied its own fictional session cookie. |

## Measurements and limits

Guestbook 384a1b29, 192 passing tests. Chromium at 320 and 1440 and WebKit at 390 covered standalone and both mounted paths in both themes with reduced motion. No document overflow. Chrome with increased contrast, doubled root type and unavailable local storage kept the switch usable on all three paths. A loaded page downloaded a postcard offline. Fresh offline navigation is outside this online service. WebKit used the opaque fallback. The existing mark and illustrated header, launcher crop, README and social card remain in place.

On the same Composer collection at 1280 × 820, the Apps button’s sampled 3rd and 97th percentile pixel luminances gave ratios of 13.81 and 13.72 across themes. These samples describe the rendered button, not every text pair. Over 90 scroll frames the dark median and p95 went from 16.8 and 19.7 ms to 16.6 and 20.3 ms. One new frame exceeded 50 ms. Light p95 went from 18.3 to 18.0 ms. Solid p95 was 18.0 ms. No speed improvement claimed.

These checks cover browser inputs, names and focus. Physical camera, operating system picker, assistive technology speech and human recognition of the portfolio identity remain separate. [Portfolio rollout](https://github.com/loftwah/app-composer/issues/1125) · [Identity programme](https://github.com/loftwah/app-composer/issues/2181).
