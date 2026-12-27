# One app, one hostname, two providers

On 20 December 2026, [Hello](https://ready.loftwah.com/) served the exact release from its custom domain. Namecheap held the registration and Cloudflare hosted DNS. The owner could keep both arrangements. No purchase, transfer, nameserver switch or record edit was needed.

## What we verified for #15

1. The [registry record](https://rdap.verisign.com/com/v1/domain/loftwah.com) identified Namecheap and listed the same two nameservers as Cloudflare. The installed Get Ready 0.9.0 domain inspector used the selected Hello workspace and Cloudflare account. At 05:13 UTC it returned an active zone. Both assigned nameservers matched the public resolver. A [second resolver](https://dns.google/resolve?name=loftwah.com&type=NS) returned the same pair. These are dated observations from two resolvers. Other caches can differ.
2. The [standalone Hello release](https://github.com/loftwah/app-composer-hello/commit/96b839a21cc8caf0529a7cade6a1249cb007edc1) ran its guarded deployment against the existing Worker and exact hostname. It verified pushed main, ran 66 tests, built and checked the upload, then verified the serving identity and sharing metadata. The [HTTPS receipt](https://ready.loftwah.com/build.json) returned 200 with a trusted certificate, zero redirects and the full commit. The deployed navigation script matched the committed bytes. That release demonstrates deployment access for this target. A zone read alone grants no authority to publish or change DNS.
3. [Get Ready](https://composer.loftwah.com/ready/guide#nameserver-help) at `7c130e231b4fa1231251b313a69b746196742476` showed how to keep the existing registrar, preserve records, review signing and compare reports. Its [registration path](https://composer.loftwah.com/ready/guide#new-domain) offers a preview first, then the official checkout with price, renewal and owner consent. We did not initiate checkout. Reviewed [Namecheap's instructions](https://www.namecheap.com/support/knowledgebase/article.aspx/767/10/how-to-change-dns-for-a-domain/), [Cloudflare delegation](https://developers.cloudflare.com/dns/nameservers/update-nameservers/) and [Cloudflare registration](https://developers.cloudflare.com/registrar/get-started/register-domain/).
4. Chromium at 1440 and 320 pixels and WebKit at 390 passed the guide, comparison and active report checks. After loading the viewer, the active test disconnected the browser before opening any report. Synthetic missing access and wrong nameservers produced distinct next steps. After clearing each one, the real report reopened with the correct zone and both matching lists. The same three layouts exercised Hello's download, restore and failed build check with successful retry. The draft survived. These were browser runs, with touch emulation at the two narrow widths.

## Repeat the check

Verify the [archive](https://composer.loftwah.com/downloads/get-ready-core.tgz) against its [manifest](https://composer.loftwah.com/downloads/get-ready-core.json) and review the source before installing. The tested archive's SHA-256 was `3e24b277503a1a3446f12c7fec3297487a4740db398dbf8333a562a392f24e64`. All 32 internal file digests matched. A later release will have a different digest.

Use the [read-only domain command](../../lib/get-ready/README.md) on the selected account. Keep its JSON in a private temporary location outside Git. Within one hour run these checks from Composer with Playwright available. The optional browser script accepts the report path only and runs against Composer's production viewer.

```sh
node tests/domain-guide.browser.mjs https://composer.loftwah.com
node tests/domain-comparison.browser.mjs https://composer.loftwah.com
node tests/domain-active.browser.mjs "$REPORT"
node --test tests/readiness-{recovery,target,report,mcp}.test.mjs
```

The 41 targeted tests passed, including permission recovery, target collisions, cancelled setup and the host-scoped read-only domain tool. A new delegation or a move to another registrar would require a separate review of records, mail, signing and consent. No migration or purchase is claimed here.
