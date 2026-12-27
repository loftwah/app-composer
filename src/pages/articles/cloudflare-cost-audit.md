---
layout: "../../layouts/Article.astro"
title: "I moved the gallery and took the bots with me"
description: "The old gallery got over a million requests in a day. I’d already moved it to Maestro."
cover: "/campaign/cloudflare-cost-audit/cover.jpg"
coverAlt: "Cloudflare Cost Audit. A raccoon in a pinstripe suit grabs a receipt streaming from a cloud."
coverCaption: "The old link still worked. So did every crawler that followed it."
published: "2026-12-27"
readerStart:
  overview:
    summary: "A redirect sent the traffic straight to the new gallery."
    label: "See what happened next"
    href: "#the-redirect-worked-perfectly"
  developer:
    summary: "Use Python 3.10 or later and a scoped Cloudflare token."
    label: "Run the read-only audit"
    href: "https://github.com/loftwah/cloudflare-cost-audit#run-the-cli"
  promptIntro: "Copy the audit prompt into your coding agent. Keep credentials in your existing environment."
  prompt: |
    Use Cloudflare Cost Audit v1.0.0 from
    https://github.com/loftwah/cloudflare-cost-audit/tree/v1.0.0
    Review the skill and collector first. Confirm the account with me.
    Use only existing, authorised read access. Never ask me to paste secrets.
    Keep raw reports local. Make no changes.

    What drove my Cloudflare bill? Separate fixed fees, posted usage and
    estimates. Tell me how current each meter is and what you couldn't read.
    Rank Workers by CPU and requests. Trace the biggest cost to a route
    if the evidence allows. Check old URLs and redirect destinations.

    Give me the safest first fix, what it could break and how to measure
    the result across both ends of the redirect. Stop before applying it.
---

I wanted to know why my Cloudflare bill kept going up. I had a fair bit of stuff in storage, including music, artwork and video. So I had a look at what it was costing me to keep it all there.

Turns out I could have deleted the lot and still had pretty much the same problem.

## The page I’d stopped using

Share is where you can [browse the artwork on Maestro](/share). Before that I had a gallery on Woodhouse. I’d moved on. Apparently I was the only one.

The old page still worked. Each time something asked for it, the Worker went off to the database and put the page together again. One request I checked made 13 database queries. The response told the browser to keep none of it.

I could see the gallery getting hammered. I also found two videos on the old domain that Maestro still linked to. Taking the whole thing down would have been a pretty ordinary way to find that out.

So we redirected the gallery and left the videos alone.

## The redirect worked perfectly

That was the problem. The crawlers followed it.

If I’d been watching the old Worker on its own, I’d have called that a win. On the account graph I could see the work turning up at the other end.

We gave the old links a marker so Cloudflare could check those arrivals before Maestro built the page. We also restricted bulk AI crawlers on the expensive routes. You can still go straight to Share. In Chrome the old link went through the browser check and landed in the new gallery. Both videos still loaded.

Across two six-minute samples, the estimated cost of Worker requests and CPU across the account fell by about 93%. Six minutes is enough to see if the work has shifted again. I wouldn’t use it to tell you what next month’s bill will be.

## Try it on something you’ve moved

I put [Cloudflare Cost Audit on GitHub](https://github.com/loftwah/cloudflare-cost-audit). You can run it with Python or give the prompt above to your coding agent. It reads the account and leaves the settings alone.

Pick a link you sent someone a year ago. Open it. Then check which Worker did the work, how much CPU it used and how far the billing data has caught up. If you change anything, compare the same length of time on both sides of the change.

There’s a good example of why the hostname matters right here. [Spin](https://spin.loftwah.com) has its own address and lets you put a few choices on a wheel. It runs on the same Worker as Maestro. A spike on that Worker alone wouldn’t tell you which app to look at.

[Run the audit](https://github.com/loftwah/cloudflare-cost-audit#run-the-cli) and start with the link you’re sure nobody uses anymore.

[Get the two comic covers on Maestro Share](/share?tag=cloudflare-cost-audit)
