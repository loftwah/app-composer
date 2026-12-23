# Check a campaign link before sharing

Open [Top Nine](https://composer.loftwah.com/share/campaigns/top-nine), pick a channel and expand **Check the campaign link**. Paste a saved link to check for an exact match on this device. A difference leaves both the original and your draft alone. Download the JSON alongside the caption and artwork. It records the template caption, source, project, artwork revision, destination and placement. Keep your edited caption in the draft download. A wording edit in your browser stays local.

Use the direct link for a message. The Bluesky template uses the shorter address to leave more room for words. X gives you an export to review manually. Changing the length of a link grants no publication rights. For a channel without clickable captions, choose an available profile link or a handout code. A profile visit alone can’t identify a particular post.

## Read the tags

A UTM parameter describes where you intend to put a link. Someone can forward it elsewhere. A preview bot can open it before anyone sees your post. These links collect no visitor identity or scan totals. The campaign heading takes you to the ordinary landing page without adding acquisition tags.

| Parameter | What it records |
| --- | --- |
| utm_source | A channel or placement such as bluesky, x, message, slide or handout |
| utm_medium | The distribution method, such as social, referral or qr |
| utm_campaign | Stable campaign slug, independent of its display title |
| utm_id | The registered public campaign key, currently the same slug |
| utm_content | The placement variant and version suffix |

New tags use lowercase letters, digits, underscores and hyphens. Keys stay within 128 characters and the full link within 2,048. Use only public labels. Keep search terms, reader IDs, private titles, signed downloads and login links out. The builder accepts only the approved HTTPS path and allowed query names. It preserves functional values such as Spin’s preset and the Studio audio fragment. Existing tags must match completely. A missing, duplicate or differently cased tag needs review. Retain older exports as written. No provider click identifiers or automatic tagging adapters are enabled.

## Check a placement with an agent

Read the same [public Bluesky record](https://composer.loftwah.com/api/share-campaigns/top-nine/bluesky) used for the draft. GET /api/share-campaigns/{campaign}/{placement} takes only registered public campaign and placement names. No workspace, recipient, destination override or private draft is accepted. Compare the saved record with the latest one before reusing a draft. For a calendar item, keep the exact link in its link field. A new destination or artwork requires a fresh review. The existing approval package binds the link, caption, media, account and schedule. Downloading a record never authorises sending.

The short path binds the registered campaign, placement, template, credit, artwork version and exact tagged URL. It redirects without a database write or analytics dependency. A previous version returns 410 after replacement. Removing the campaign or placement returns 404. Run the normal release to withdraw a placement. Responses disable caching. Direct links and printed QR codes still open their public destinations, so use public pages only. Save the JSON to retain the original association after a change.

Run `node --test tests/campaign-links.test.mjs tests/share-campaigns.test.mjs tests/share-approval.test.mjs` and `node tests/campaign-record.browser.mjs http://127.0.0.1:4321` for a local check.
