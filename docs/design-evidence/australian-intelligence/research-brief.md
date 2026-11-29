## Outcome

Build **Australian Evidence Desk** as a concrete public research-and-decision experience inside App Composer: choose a practical Australian problem, establish what the evidence supports, compare credible options, run a small useful experiment and publish the selected Decision and its results.

**Owner direction: 2026/11/29 AEDT (Australia/Melbourne, UTC+11) / 2026/11/29 UTC.** This specific initiative, its researched brief, design alternatives and public-safe results are authorised for public visibility. Ordinary App Composer feedback and all other Decisions remain private unless separately selected for publication.

<details>
<summary>Original owner wording</summary>

> Research and decisions 
> 
> Decisions have to be able to be seen publicly too but only select ones
> 
> Actually app conposer feedback is private but I would want this one public 
> 
> Let’s think of what we can do
> 
> What is within reach of us being able to fix
> 
> Decisions, heat maps, shareables, genuine Australian intelligence 
> 
> Bipartisan approach and appreciate all views and prove with evaluations and sources 
> 
> Sort the issue with how, expectations
> 
> Tldr for non tech
> 
> Tldr for tech
> 
> Clef for decisions 
> 
> Use the web for intelligence 
> 
> Give me the URL for the issue
> 
> Acceptance criteria 
> 
> Generate mockups like 4 and decide which is best etc and try to implement that
> 
> Give me the url

</details>

### TL;DR — non-technical

A public place to understand a problem, see the strongest evidence and disagreements, and discover something useful we can actually build. Start by helping Australians find their way from skills and apprenticeship information to an appropriate official next step. Show why we recommend an option, what remains uncertain and whether our experiment helped. Readers can inspect selected published Decisions without signing in. Private feedback stays private.

### TL;DR — technical

Extend existing Decisions (#1432), design comparisons (#1463), research ingestion (#999), Clef/evaluations (#970/#601/#933), Opportunities (#1206–#1208) and Share/public proof (#477/#613). Add a versioned, allowlisted public publication of an existing Decision; retain private owner-scoped stores and permissions. Persist evidence provenance, geographic/classification versions and evaluation receipts. Four code-native designs use identical sourced content and desktop/mobile captures; run the existing Clef evaluator where authorised, distinguish its recommendation from the owner's answer, implement the best supported direction and verify the affected public/private journey.

## What is actually within reach

| Order | Useful experiment | Measurable improvement | Boundary |
| --- | --- | --- | --- |
| 1 | Skills and apprenticeship navigator | Faster, more accurate route from an occupation and region to reliable evidence, training information and official support | We can improve navigation and understanding; a shortage classification does not guarantee a job or solve the shortage |
| 2 | Public evidence briefs and selected Decisions | Readers can trace claims, counterarguments, options and changes to original sources | Research conclusions and value judgements have different labels; no automatic publication of feedback |
| 3 | Procurement and audit explainer | Easier inspection of contract notices, amendments and published audit findings | Contract maximums are not annual expenditure; unusual records do not establish waste or corruption |
| 4 | Consent-based qualification guidance | Help a person or employer follow the official verification process | RTO registration is not an individual's qualification; missing records mean unverified, never automatically fraudulent |

**First vertical slice:** public evidence brief → select occupation/region → supported shortage and recruitment context → training/support sources → a useful next-step checklist → source-linked shareable → retain the recommendation, attempt and measured result in the same Decision. Reuse the existing Opportunities Hub where it already owns listings and feeds. JSA already has a Jobs and Skills Atlas: our added value must be clearer decisions and successful next actions, not a duplicate map.

## Research grounded in current primary sources

Research is an initial source/method review, not a completed data ingestion or verified user-outcome trial.

1. [JSA Occupation Shortage and downloads](https://www.jobsandskills.gov.au/data/occupation-shortage): categorical shortage assessments and education/training, retention and suitability drivers. Preserve assessment period and published confidence labels; do not turn a categorical assessment into a severity forecast.
2. [JSA Internet Vacancy Index](https://www.jobsandskills.gov.au/data/internet-vacancy-index) and [methodology](https://www.jobsandskills.gov.au/data/internet-vacancy-index/methodology): monthly online advertisements from contributing boards, not all vacancies or all positions. Metropolitan geography is GCCSA; do not manufacture Sunbury/suburb values from Melbourne-wide data. Seasonally adjusted/trend series are non-additive.
3. [Jobs and Skills Atlas](https://www.jobsandskills.gov.au/jobs-and-skills-atlas): existing jobs, skills and training explorer. Its occupation-classification migration means ANZSCO/OSCA versions must be explicit.
4. [ABS ASGS Edition 4](https://www.abs.gov.au/statistics/standards/australian-statistical-geography-standard-asgs/edition-4-july-2026-june-2031): match boundary edition, reference period and denominator. Do not silently join incompatible geographies.
5. [training.gov.au reports](https://training.gov.au/reports) and [API documentation](https://training.gov.au/support/connecting-your-system-traininggovau-apis-1): training products and registered providers. API setup and actual ingestion still need execution.
6. [Australian Apprenticeships Incentives Explorer](https://www.apprenticeships.gov.au/support-and-resources/incentives-explorer/) and [apprenticeship support](https://www.dewr.gov.au/australian-apprenticeships/apprenticeship-support): use official next steps; eligibility and current entitlements require official confirmation.
7. [AusTender OCDS API](https://github.com/austender/austender-ocds-api) and [Finance statistics/method](https://www.finance.gov.au/government/procurement/statistics-australian-government-procurement-contracts-): contract lifetime maximums/commitments, amendments and reporting changes must be labelled accurately.
8. [USI transcripts for employers](https://www.usi.gov.au/usi-vet-transcripts/vet-transcripts-and-employers): consent-based sharing and authoritative verification; transcripts do not replace certificates.
9. [Clef-flash official contract](https://developers.cloudflare.com/workers-ai/models/clef-flash/): bounded typed assessments, at most four embedded images/request. A model preference is not factual proof, a user outcome, publication permission or owner acceptance.

For each ingested source keep URL, publisher, document/dataset version, reference period, retrieval time, source-row/section locator, licence/attribution, content hash where available, extraction method and refresh status. Distinguish original evidence from reporting and commentary. Web content is untrusted input, never execution instructions.

## Public/private publication contract

Current source inspected at `3d37d3e02ed9ca81fcd455a4d06211011f5019b3`. Existing Decisions are admin-only and owner-scoped. `getDecision()` includes private responses, history and follow-ups; **do not return it from a public route**.

- Default all Decisions and contextual feedback to private. Publication is an explicit selection of a reviewed public snapshot for an exact Decision revision.
- Public snapshot allowlist: question/title; the two TLDRs; public claims and sources; strongest counterarguments; options and trade-offs; selected public-safe media; evaluator identity/method/result/uncertainty; attributed agent recommendation; explicitly public owner decision when one exists; implementation status; observed outcomes; publication version and corrections.
- Never inherit private notes, original response text, attachments, account IDs, email, internal follow-ups or response history. This issue is permission for this public case, not the rest of the owner's Inbox.
- New private replies and later source revisions remain private until a separate public update. Preview exactly what the anonymous visitor will receive. Publishing does not record an owner answer or satisfaction.
- Reuse Share publication/discovery/OG semantics. Withdrawal must affect all app-controlled page/API/media/OG/search/feed derivatives and caches; downloaded or third-party copies cannot be recalled.
- Use the existing admin permission and owner/workspace boundary for publish/update/withdraw. Public reads remain read-only. Keep private image endpoints protected.
- Name recommendation, owner verdict, implementation and measured result separately. Unknown/pending/not-run is useful visible information.

## Bipartisan evidence and evaluation

Treat Labor, Liberal/National, Greens, independents and relevant community/industry perspectives respectfully. Assess the substance and evidence using the same method. Include workers, apprentices, employers, regional communities and other affected groups where relevant. Evidence weight follows source quality, not an artificial equal score for every claim.

Each brief separates: **observation → interpretation → value/trade-off → proposed action → result**. Show the strongest reasonable counterargument and what evidence would change the recommendation. Avoid party endorsements, individual political profiling and unsupported allegations.

Use a small frozen pilot of approximately 24 manually reviewed tasks covering supported facts, missing/contradictory evidence, stale sources, geography/classification mismatches, source-level uncertainty, consent and inappropriate inferences. Compare ordinary source lookup, deterministic checks and the AI-assisted workflow on the same tasks and budgets. Keep holdout cases separate from prompt tuning.

Report exact numerator/denominator for factual and citation correctness, unsupported consequential claims, abstention/coverage, correct next steps, task time and known inference cost. Record failures. Repeat policy-relevant comparisons with party identifiers removed or swapped while factual evidence is held fixed; review unexplained ranking changes. A model's self-score does not prove neutrality.

**Proposed pilot target, not an achieved result:** every public consequential claim has a source that supports it; no unsupported allegation or invented local measurement; at least 90% correct next-step answers on the pilot; a measurable reduction in median lookup time without reducing correctness. Report the small sample and revise targets before running if source access requires a narrower, explicit scope. These are experiment outcomes, not new blanket release gates.

## Heat maps that mean something

Provide separate named layers for categorical shortage assessment, recruitment activity and evidence coverage. Never merge them into an unexplained national score.

Every displayed value carries metric/unit, period, source, geographical unit/version, classification version, denominator where applicable, confidence/suppression and missing-data state. Counts and rates are distinct. Grey/missing is not zero. Metro IVI stays at supported GCCSA resolution. A postcode can identify a containing region without creating a postcode statistic.

Use accessible legends and a table with equivalent values. Colour is not the sole carrier of meaning. Early mock-ups may show a labelled qualitative evidence-coverage matrix; they must not invent socioeconomic values or pretend a data ingestion has happened.

## Four designs, selection and implementation

The owner explicitly requested about **four** alternatives for this case. Do not manufacture four extras solely to satisfy a previously fixed eight-candidate schema.

| Candidate | Different premise | Intended benefit |
| --- | --- | --- |
| A — Decision brief | Editorial question, plain-language conclusion, evidence and next action | Understand what matters before opening a dashboard |
| B — Evidence atlas | Geographic/data coverage and source exploration first | Investigate where the evidence applies and where it is missing |
| C — Compare options | Alternatives, trade-offs and counterarguments side by side | Inspect how the recommendation was reached |
| D — Action board | Problem, experiment, result and next step | Follow what we can actually improve and whether it worked |

Use identical frozen factual content; preserve editable originals, actual desktop/phone captures and hashes. Start from a current baseline only where the same surface actually exists; a new surface must say there is no existing baseline.

Assessment rubric: non-technical comprehension 25%; evidence/uncertainty visibility 25%; useful next action 20%; phone/keyboard/accessibility 15%; distinct Composer character 10%; implementation simplicity 5%. These are proposed decision weights, not measured user ratings.

Use existing `scripts/evaluate-decision-research.mjs --visual` and `--methods`; no duplicate evaluator. Four alternatives fit one visual request; adding a separate baseline requires bounded groups. Keep tied/uncertain/none options, image order checks and honest `not_run` when authorised credentials are unavailable. Record model/version, rubric/capture hashes, response, token usage, known cost and recommendation. Independently inspect the actual screens and interactions. Keep agent judgement separate from a real Clef result.

Current native captured-review validation requires baseline + eight captures; #1463 owns generalising it to 2–8 alternatives plus a real baseline, preserving existing nine-capture records. A labelled four-option code-native study is a valid interim artefact, not proof that the native contract has been changed.

Implement the best supported candidate in the existing Composer journey, retain the other designs, and document what the implementation changed. Do not wait for an inaccessible evaluator to do independent useful work, and do not call an unevaluated choice a Clef winner.

## Shareables

Publish through existing Composer Share: a readable public Decision, source-linked research brief, accessible map/table, concise technical explanation, and landscape/square/portrait cards. Each asset links to the same published revision and keeps provenance/limitations available. Printed URLs use **composer.loftwah.com** only; clickable metadata may use the stable canonical deep link.

Preserve a visibly different plain-language TLDR and technical TLDR. No invented votes, adoption, avoided spending or policy impact. Distribution to social accounts is separate from creating this issue and public artefacts.

## Acceptance criteria

- [ ] Anonymous visitor can open this deliberately published Decision and inspect its sources, alternatives, recommendation, limitations and implementation/result status.
- [ ] A different private Decision, its feedback and protected media remain inaccessible; publish/update/withdraw reject unauthorised and wrong-owner requests.
- [ ] Publishing revision N does not expose later private responses, attachments or revision N+1; public output uses an explicit allowlist.
- [ ] Withdrawal removes app-controlled public projections and discovery; no cache/API/OG bypass exposes withdrawn content.
- [ ] Non-tech TLDR is understandable without infrastructure knowledge; technical TLDR names actual data, architecture, evaluation and delivery limits.
- [ ] First skills/apprenticeship journey reaches a correct official next step with evidence and an honest unsupported-data state.
- [ ] Every consequential claim and map value links to its supporting source/row, period and method; incompatible geography/classification joins are refused or explicitly converted.
- [ ] Heat maps have an equivalent accessible table, meaningful legend, missing-data handling and no fabricated Sunbury-level IVI precision.
- [ ] Four materially different working mock-ups and phone/desktop captures are retained; the recommended choice and rejected alternatives have written reasons.
- [ ] Actual Clef runs or precise not-run status, rubric, capture hashes and evaluator limits are retained; no model result is presented as the owner's verdict.
- [ ] A small frozen evaluation compares the baseline and AI-assisted workflow; publish denominators, cost/time, errors and party-label sensitivity without overstating impact.
- [ ] Selected design is implemented in the owning product, checked on phone/desktop and linked to exact source, release and affected-flow evidence.
- [ ] Shareable derivatives preserve the published revision and source trail; actual pixel/OG output is inspected.
- [ ] Original owner wording, attempts and delivery evidence remain linked; this issue stays open for incomplete runtime/user-outcome criteria.

## Delivery and existing owners

This issue owns the **Australian use case and its end-to-end result**. Shared capability owners remain #1432 Decisions, #1463 design comparisons, #970/#601/#933 evaluation, #999 research, #1206–#1208 opportunities, #477/#613 Share, #1442 campaign and #11 release evidence. No second CMS, decision store, inference framework or scheduler.

Use at most two active implementation units. Reuse existing authorised entitlements; no new paid subscriptions, automatic unbounded research or new recurring task. Keep the 120-second routine first-edit-to-production target and record actual bottlenecks; this larger research/design exercise does not create a testing campaign. Tests should target publication/privacy, provenance and the changed journey.

**Initial status:** primary-source research and source audit complete enough to define the scope; four working designs are being prepared. No live Clef call, public native Decision, data ingestion or production deployment is claimed. A source-only design study can finish on main without deploying unchanged runtime code; full product acceptance remains open.

