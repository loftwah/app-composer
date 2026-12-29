---
layout: "../../layouts/Article.astro"
title: "I moved the gallery and took the bots with me"
description: "The old gallery link got nearly four times as many requests. Cloudflare could redirect them without running the gallery code. Across the account, Workers CPU fell 92.7% between two 45-minute samples."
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
    Use Cloudflare Cost Audit v1.1.0 from
    https://github.com/loftwah/cloudflare-cost-audit/tree/v1.1.0
    Review the skill and collector first. Confirm the account with me.
    Use only existing, authorised read access. Never ask me to paste secrets.
    Keep raw reports local. Make no changes.

    What drove my Cloudflare bill? Separate fixed fees, posted usage and
    estimates. Tell me how current each meter is and what you couldn't read.
    Rank Workers by CPU and requests. Trace the biggest cost to a route
    if the evidence allows. Check old URLs and redirect destinations.
    Compare projects I thought had stopped with observed traffic and scheduled
    jobs. Use --expect-idle for known quiet Workers. Flag missing evidence and
    check what still depends on each project before recommending cuts.

    Give me the safest first fix, what it could break and how to measure
    the result across both ends of the redirect. Stop before applying it.
---

I knew my Cloudflare bill was getting expensive. What I didn’t know was that I was still paying for work we’d moved on from. Every time a crawler hit the old Woodhouse gallery, a Worker built the page all over again.

Here’s how the first prompt started.

> Can we please figure out our cloudflare billing and usage?

My 9 December invoice came to US$27.52. R2 cost me 84 cents. Workers CPU cost me US$20.78. The other US$5.90 covered the plan and requests.

Then I put a number on it.

> Yes we need to ensure this is under $50 each month please figure that out across our projects

In the cycle that started on 9 December, CPU alone had already clocked up US$38.26 through 25 December UTC. I wanted to know which project was doing all that work.

## The page I’d stopped using

Share is where you can [browse the artwork on Maestro](/share). Before that I had a gallery on Woodhouse. I’d moved on. Apparently I was the only one.

From 9 to 26 December, Woodhouse accounted for about 93% of the Workers CPU time I measured. On 26 December the old gallery got about 1.1 million requests.

The old page still worked. Each time something asked for it, the Worker went off to the database and put the page together again. One request I checked made 13 database queries. The response told the browser to keep none of it.

I could see the gallery getting hammered. I also found two videos on the old domain that Maestro still linked to. Taking the whole thing down would have been a pretty ordinary way to find that out.

So we redirected the gallery and left the videos alone.

## The redirect worked perfectly

That was the problem. The crawlers followed it.

If I’d been watching the old Worker on its own, I’d have called that a win. On the account graph I could see the work turning up at the other end.

We gave the old links a marker so Cloudflare could check those arrivals before Maestro built the page. We also restricted bulk AI crawlers on the expensive routes. You can still go straight to Share. In Chrome the old link went through the browser check and landed in the new gallery. Both videos still loaded.

## How can one link get more requests than all the Workers combined?

Say a crawler asks for the old gallery. That counts as **one request to the old URL**. Cloudflare sends back the new address from its edge network. That redirect alone uses **zero Worker requests**. If the crawler follows the link, it makes a separate request to Maestro. That’s where I had to check whether the gallery code ran again.

I compared two 45-minute stretches on 27 December, from 01:13 to 01:58 and 02:03 to 02:48 UTC.

- **Incoming traffic to the old URL** rose from **27,130 to 107,749 requests**. Every request in the second sample got a redirect.
- **Requests that ran a Worker** across all projects fell from **45,398 to 7,444**.
- **CPU time across all Workers** fell from **4,184 seconds to 306 seconds**, down **92.7%**.

I don’t know why the old link got busier. I do know that the 107,749 redirects didn’t mean we built 107,749 gallery pages.

At [Workers Standard rates](https://developers.cloudflare.com/workers/platform/pricing/), the requests and CPU together came to an estimated **9.73 US cents in the first sample and 0.83 cents in the second**. That’s a 91.4% drop before included usage. You can [check the figures in two rows of CSV](https://github.com/loftwah/cloudflare-cost-audit/blob/main/docs/gallery.csv).

That works out to a difference of just under nine cents. Other projects were running too, so I can’t tell you how much of the difference came from each change. I’ll need a full billing cycle to know whether I’ve got the account under US$50 a month.

## What else was doing unnecessary work?

> cool can you hunt our other projects too?

On LoftwahFM I checked a listening stats query for 40 recordings. With the index in place, changing the order the database joined the tables cut the number of rows it read from 29,766 to 558. I checked all 239 rows it returned. Same results.

> Good let's turn this audit into a skill file the way a skill file should be made too

## Try it on something you’ve moved

I put [Cloudflare Cost Audit on GitHub](https://github.com/loftwah/cloudflare-cost-audit). You can run it with Python or give the copyable prompt at the top of this page to your coding agent. It reads the account and leaves the settings alone.

Pick a link you sent someone a year ago. Open it. Then check which Worker did the work, how much CPU it used and how far the billing data has caught up. If you change anything, compare the same length of time on both sides of the change.

There’s a good example of why the hostname matters right here. [Spin](https://spin.loftwah.com) has its own address and lets you put a few choices on a wheel. It runs on the same Worker as Maestro. A spike on that Worker alone wouldn’t tell you which app to look at.

[Run the audit](https://github.com/loftwah/cloudflare-cost-audit#run-the-cli) and start with the link you’re sure nobody uses anymore.

[Read the follow-up on unexpected charges and the Cloudflare wishlist](https://gist.github.com/loftwah/a8450c07fb835dfbaa1a6fe26f4155e7). It compares two full days of usage and explains why the account still went over budget.

[Get the two comic covers on Maestro Share](/share?tag=cloudflare-cost-audit)
