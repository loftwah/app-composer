# Display Cabinet

[Pool Room](/pool-room) is Maestro’s installation. Open a print, film or project from the gallery. The detail address includes a stable exhibit ID. A title search stays in the URL through Previous and Next. Browse all clears the filter. Back to Composer returns to the front door.

Select a frame or use its numbered link below the room. Back returns focus to the frame’s link or to the gallery card you used. Choose [Gallery view](/pool-room?view=gallery) to skip the 3D download. You can still follow the same links if JavaScript or WebGL is unavailable.

The room loads Three.js when it enters the viewport. It displays up to three thumbnails at a time. On a phone, the two side frames sit below the centre frame to give the first exhibit more space. Reduced motion skips the short camera move. Rendering stops when the camera settles, when you scroll past it or when you switch tabs. No film plays in the room.

## Curate the room

In EmDash, choose **Publishing → Pool Room** or follow **Manage exhibits** in the room. The collection serves the whole installation. Like Share artwork, it requires an active installation administrator with `plugins:manage`. Workspace editors and Studio grants alone give no right to change it. They can still visit the public collection.

1. Choose a source. From [Media Studio videos](/media-studio/films#studio-showcase-films), **Add to Pool Room** opens the corresponding eligible film. This link only selects a source. Nothing has changed yet.
2. Write a short caption and choose the position and destination. Featured work comes first. Use **Save private draft**. Check the preview and the linked original before publishing.
3. **Publish saved placement** requires confirmation. A later edit stays private until you publish again. A stale revision, changed source or lost role blocks publication. If a save is interrupted, keep your unsaved text and reload to inspect the stored draft or public version.
4. **Hide from room** removes the entry on the next request. Its saved draft remains available. Discarding a draft keeps any public placement. Neither action withdraws the source. Use the source application to withdraw it.

## Source and read contract

The HTML route and `GET /api/display-cabinet` project the same saved releases. Neither returns drafts, account information or storage history. Open a result with `?exhibit=SOURCE` on the returned path. A missing exhibit returns 404. Failure to read D1 returns 503. There is no new agent grant. Agents can read public results and hand the administrator a proposed caption and placement.

- Local Share work must be listed by `nativeShareArtwork()` and match the approved original SHA-256 in the installation. A release that removes or hides a record or changes its original invalidates that placement. The original and thumbnails retain their own distribution rules.
- An approved Studio film must still match its showcase title, slug, public sitemap listing, media ETag and WebP poster ETag. The [Studio showcase](https://github.com/loftwah/composer-media-studio/blob/main/src/lib/gallery-showcase.ts) alone can include an unlisted film. Missing checks, an unavailable feed, or a sitemap index instead of a bounded URL set keep films off display. [Studio media](https://github.com/loftwah/composer-media-studio/blob/main/src/lib/public-media.ts) reports the first 32 hex characters of its SHA-256 as the ETag.
- The same check gates the local poster endpoint. It rechecks the poster validator on the image response. Cabinet HTML, JSON and poster responses use no-store. The showcase feed uses no-store and Studio can cache its sitemap and media for 60 seconds. An open page or downloaded copy can outlive a withdrawal. Reload to check current status.

## Install elsewhere

Start from [the installation file](../config/display-cabinet.json). Set a distinct installation key, accessible name, unique single-segment path and treatment. Set `studio` to false and `films` to an empty array unless using the existing Maestro Studio adapter. Replace the artwork list with your own published native Share IDs and original SHA-256 values. Set the thumbnail origin to your Share origin. Use same-host campaign WebP thumbnails. The existing source must already supply the title, text alternative and destination. No prompt, URL or embed can be entered in the placement editor.

Start with `initial: []` or reviewed placements whose version matches the source digest or media and poster validators. The installation defaults apply until the first edit. Apply [migration 0071](../migrations/0071_display_cabinet.sql) and release with the installation. Retain its key through later releases to keep curation. Setting `enabled` to false removes the public route and navigation and disables the handlers without deleting curation. Linkarooie remains at its existing route and stores its own work independently.

Run `node --experimental-strip-types --test tests/display-cabinet.test.mjs` for the role, revision, visibility and source checks. Run `node tests/display-cabinet.browser.mjs http://localhost:4321` with installed Playwright engines for the gallery journey. Run `node tests/display-cabinet-scene.browser.mjs http://localhost:4321` against the default installation to check frame selection, keyboard navigation, Back, WebGL context loss and the gallery without JavaScript. Use an isolated signed-in fixture for changes. The public checks need no authorisation.
