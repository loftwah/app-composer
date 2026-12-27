# Two invitations for 2027

[Campaign research #2307](https://github.com/loftwah/app-composer/issues/2307) · [Evidence from Anomaly, OpenCode and two peers](anomaly-opencode.md) · [Campaign source](../../../src/lib/share-campaigns.ts)

## Try the two packages

1. **[Pick a film after the build](https://composer.loftwah.com/share/campaigns/build-break).** For a development team choosing a movie, use the [Tech on film poster](https://composer.loftwah.com/share/artwork/composer-spin-rotation-tech-films) in a group chat. Give each person a veto. Open [the five-film wheel](https://spin.loftwah.com/?preset=tech-films), replace one title and share the changed wheel. The useful outcome is a group making its own version. Use the tagged direct link from the kit.
2. **[Cut two intros](https://composer.loftwah.com/share/campaigns/two-intros).** For musicians and editors, lead with the [Maestro cover](https://composer.loftwah.com/share/artwork/maestro-brand-card-private-press) on Bluesky. [Load After Hours](https://media.loftwah.com/tools/audio-trim#example=after-hours), add seconds 1–4 and 8–11 as separate selections, export the sequence and swap the order. Ask for a start time. The [tutorial](https://composer.loftwah.com/media-studio/tutorial#audio-trim-demo) shows the source edit. Keep the listener's file local.

Both kits include editable Bluesky, message and X copy, credited artwork, alt text and QR links for slides and handouts. Select a channel before downloading a draft. The URL carries the campaign, placement and angle. No social post or outreach was sent.

## First trial

Would a film challenge open on the promised films? The generic Spin address started on food. The tagged link reached the right five options on both WebKit at 390 pixels and Chromium at 1366. The generic link reached them on neither. The [browser trial](../../../tests/campaign-landings.browser.mjs) reversed order between engines and used a fresh context per visit. Rerun with `node tests/campaign-landings.browser.mjs` from the repository root. It checks the signed-out landing before interaction and blocks writes. The result supports retaining the preset. It tells us nothing yet about audience response.

## Ranked next experiments

| Priority | Basis and assumption | Measure and effort | What might go wrong |
| --- | --- | --- | --- |
| 1. Start on a usable wheel | The trial above directly verifies the first screen. Immediate editing could earn a second draw. | Compare changed wheels per tagged arrival. Low setup. | A group may prefer the original five. |
| 2. Offer a free listening exercise | [OpenCode's free start](https://opencode.ai/) suggests delaying setup. A local sample could make editing approachable. | Compare completed exports with a tutorial-first link in an opt-in session. Low setup. | A short clip may hide the hard part of editing a full song. |
| 3. Link charts to runnable evidence | [OpenCode Data](https://opencode.ai/data) offers a public comparison. Developers may want the underlying test. | Compare successful reruns with a static chart. Medium effort. | Curiosity may end at the chart. |
| 4. Show a real repair | [Claude Code](https://claude.com/product/claude-code) demonstrates a defect. A matched repair may help people adapt a project. | Compare verified first changes against a generic prompt. Medium effort. | A specific fault can be irrelevant to another project. |
| 5. Schedule a game night | [Anomaly](https://anoma.ly/) links to live trivia. A shared time may encourage return visits. | Compare seven-day returns against an always-open challenge. High coordination cost. | Time zones may exclude interested players. |

## How to judge the next run

Use existing campaign IDs `build-break` and `two-intros`. Compare one change at a time within the same audience and window. Keep the current destination if the promised task becomes harder to complete. Separate referral arrivals, qualified responses, cited links, saved edits, independent deployments and seven-day returns. Record only events already available or supplied with consent. A landing-page request cannot count as a deployment. Audience reach, attribution, retention and Workers AI usage remain unmeasured. The trial used no paid promotion or inference.

For [campaign planning](https://github.com/loftwah/app-composer/issues/1017) and [growth review](https://github.com/loftwah/app-composer/issues/1040), keep the preset, adapt the free-start approach and reject star totals as an activation metric. Revisit on a changed product path or new evidence in the existing review cycle.
