# STEP5-01 — Share Focus mode

Production source `8cb86555d8dbe1585989d8220fc874d7cc4be638`, Worker `9d88f965-3698-49df-ab09-6e8ffc97a87b`, delivered by [PR #2267](https://github.com/loftwah/app-composer/pull/2267). Guarded release passed in 60.5 seconds after one harness-level 120-second command timeout stopped the first attempt during asset upload, before the Worker version changed.

## What changed

- The existing artwork detail page gains a native full-viewport **Focus mode** dialog.
- The media stage fills the available viewport with Fit and Zoom controls, while the footer keeps Like / Not for me, original download and Find similar beside the work.
- Escape, the Close button and backdrop click dismiss the dialog. Focus returns to the Focus mode trigger.
- The trigger is progressively enhanced; without JavaScript, the existing Full size link remains the path.
- Mobile footer actions wrap so the original download remains fully visible.
- Reduced-motion, forced-colours and opaque material fallbacks are included.

## Evidence

| Viewport | Local Focus mode | Live release |
| --- | --- | --- |
| 390 × 844 | [open](focus-390.png) | [open](live-focus-390.png) |
| 1440 × 1000 | [open](focus-1440.png) | — |

The live phone check opened the real Bogan Hustler dialog, focused Close, confirmed 390 px with no horizontal overflow, switched to Zoom and dismissed with Escape. Focus returned to **Focus mode**. The original download action measured 50 px high.

## Limits

- Browser emulation, not physical-device or screen-reader acceptance.
- No owner feedback or Decision answer was written.
- Focus mode currently previews the exact public preview rendition; original download remains separate.
