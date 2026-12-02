# Standard.site article fixture

Run `node benchmarks/atproto/validate-standard-site-article.mjs` to check the mapping offline. It checks the selected fields against the retained public observations, the article source and the checked-in web-cover bytes. Run `node --test tests/standard-site-article.test.mjs` for the refusal cases.

## Verified web baseline

On 3 December 2026 AEDT, the article returned HTTP 200 with the exact canonical URL and heading in the [fixture](standard-site-article.v1.json). The [article index](https://composer.loftwah.com/articles/) linked to it. The page exposed a site name, description, publication date and JPEG cover. Its HTML advertised no article feed or Standard.site document link. The root publication verification endpoint returned HTTP 404. [Live article](https://composer.loftwah.com/articles/workers-ai-to-original)

## Local mapping

Both [official lexicons](https://tangled.org/standard.site/lexicons) were reviewed at Git revision `549453e37a4e15e8318f5b7655b230d0925b9e02`. The fixture records hashes of their TypeScript definitions. Both records use TID keys. The publication supplies a name and base URL. The document points to that publication and supplies a title, relative path and timestamp. [AT Protocol TID syntax](https://atproto.com/specs/tid)

The `.invalid` identity and both record addresses are synthetic. Midnight UTC is a fixture convention for a page that provides only the date. Its publication name is the observed site name. A contributor DID would require separate attribution evidence. The cover has a public URL and measured bytes. A future `coverImage` needs an actual PDS blob reference.

## Publication boundary

The draft requires explicit authority for the destination PDS and publisher DID, a chosen timestamp policy, and any contributor or cover references. An independent reader must then discover the records and resolve the publication verification route and article link against the actual record addresses. Update, deletion, replay and partial failure still need to be exercised. This check establishes local mapping consistency. [Standard.site verification](https://standard.site/docs/verification)
