# One arcade card, two games

In [Guess the Year](https://composer.loftwah.com/play/guess-year), try an answer as a guest. Choose **Link player card**. A separate [Player window](https://app-composer-player.loftwah.workers.dev/) offers four fictional names. Pick one and create a card. Check the game and ID before choosing **Share card**. Your answer stays on screen when you return.

Keep that window open. In [Arcade Wars](https://composer.loftwah.com/play/arcade-wars), link the same card. Check the matching ID and confirm again. Only player one gets the name. The other player stays a guest. Each game has its own connection and keeps its answers, turns and scores in that tab. Finish a round before reloading or leaving. The games have no cross-device save. Changing cards, disconnecting or signing out leaves a round in progress.

If a popup is blocked or storage is unavailable, play as a guest. If a card window closes or stops responding, use **Link player card** again. Each connection lasts at most 15 minutes. A new approval for that game replaces its previous grant. Use **Disconnect** for one game or **Sign out of both games** to revoke both. A closed window can leave an inactive grant listed until expiry.

## What the player controls

The independent site keeps a fictional name, an ID and temporary grants in its own browser storage. Anyone using that browser profile can manage them. A name change retains the ID and ends both sessions. Export gives you the name and ID in a versioned JSON file. It cannot restore the card or authorise a session. Deleting the card or clearing this site’s data permanently loses the ID. Making another card creates a new one.

No registration, login provider, real account lookup or migration is involved. The two games receive a display name and synthetic ID only after approval. Neither field gives access to saves, other accounts, assistant memory or Composer administration. The card stays out of links, scorecard images and gameplay permissions.

## Source and verification

The [owner brief](https://github.com/loftwah/app-composer/issues/44) and [product direction](https://github.com/loftwah/app-composer/issues/1) call for independent player identity. [Bubbles](https://github.com/loftwah/bubbles/blob/main/src/persistence/README.md) already keeps its own stable profile and recovery rules. Foilbury has its own authenticated players. These two workshop games had guest rounds only. They can try a shared display card without importing any of those accounts.

[Player source](https://github.com/loftwah/app-composer-player/tree/0e07248ae14b51a312e8382d5bd253a7f86fd755) serves a static site. [The Composer pin](../lib/player/source.json) names the reviewed commit, manifest digest and [release receipt](https://app-composer-player.loftwah.workers.dev/build.json) digest. The card opens in its own origin. Composer consumes a reviewed interaction directly from that site. No mount or Worker service binding is involved. Standalone profile management works without either game.

Run `node scripts/check-player.mjs` from this checkout for a read-only verification of the public receipt, manifest, files and headers. No player state is requested. Agent access stops at public configuration and verification. The human playing decides whether to open and approve a link.

The consumer checks the [postMessage sender and exact window](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage), game, provider build and a fresh proof before transferring one [dedicated port](https://developer.mozilla.org/en-US/docs/Web/API/MessageChannel). Both ends check the game and challenge. Each read uses a new nonce and increasing sequence. Player checks a current session for that game in its own storage and keeps its session secret. The game rejects additional fields, mismatched replies and expired grants. Hidden tabs mask the card. On return they need a fresh reply within 15 seconds and still respect the original expiry.

This checks contact with the reviewed site and a live device grant. It cannot authenticate a real person or defend against someone controlling the device or either site. Both games share an origin. A game path alone cannot isolate hostile same-origin scripts. Keep the interaction display-only. Remote accounts, private data, takeover recovery, public signup and authorisation for gameplay require separate decisions.

[Cloudflare’s static asset terms](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) list unlimited free static asset requests and no extra storage charge, checked 28 December 2026. The standalone deployment uses eight static files, no server code and no bindings. Existing Composer hosting has its own costs.

## Replay

Run `node --experimental-strip-types --test tests/player-card.test.mjs`. In the pinned Player checkout, install its frozen lockfile and run `pnpm check`, `pnpm browser` and `pnpm build`. With Composer running locally, pass its loopback address, the Player build and a private screenshot directory to the browser test.

```sh
node tests/player-card.browser.mjs http://localhost:4970 ../app-composer-player/dist /tmp
```

The test maps both exact HTTPS origins to local content in isolated browser contexts. Append `--live-player` to use the deployed static provider for the positive cases. The failure cases substitute a stale build and simulate a network outage. Chromium and WebKit check matching IDs, separate approvals, guest progress, player two, blocked and closed windows, denial, revocation, sign-out and re-linking. Desktop Chromium also simulates a hidden document for 20 seconds, resumes it and checks hidden revocation. These are browser checks, separate from a physical phone or a real-account trial.

To check both published games against the published Player, run `node tests/player-card.browser.mjs --live-pair <Composer commit>` with the full deployed Composer SHA and its matching Player pin. This mode checks both releases before and after the replay. It uses a fictional card in a fresh browser context at each width, permits only GET requests to the two sites and saves no screenshots. Use the local replay for stale builds, simulated expiry and network loss.
