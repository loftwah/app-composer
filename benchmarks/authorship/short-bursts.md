# What happened when we submitted short excerpts?

Pangram 4.1 returned a verdict for all 64 submissions. It labelled all 32 excerpts of wholly generated drafts AI and all 32 excerpts of archival research writing Human. The same 150 words received the same document label when submitted as one passage and as two separate 75-word excerpts in all 16 parents. The provider balance decreased by US$4.00 during the registered run. [Registration](short-bursts-protocol.md) · [Public evidence](short-bursts-evidence.json) · [Exact inputs and attribution](short-bursts-corpus.json)

| Submitted words | Known archival human | Known generated |
| --- | ---: | ---: |
| First 55 words | 8/8 Human | 8/8 AI |
| First 75 words | 8/8 Human | 8/8 AI |
| Second 75 words | 8/8 Human | 8/8 AI |
| Joined 150 words | 8/8 Human | 8/8 AI |

These are eight independent text families with matched human and generated passages, four repeated conditions per parent, two local writing models and one returned detector version. Under an independent binomial sampling assumption, zero wholly Human results among eight wholly generated parents at each length still gives an exact one-sided 95% upper bound of 31.2%. The fixture is curated and cannot establish a population miss rate. It supplies no evidence that this fixed split defeats Pangram on this set. We followed the provider's 50-word minimum. Short messages, model changes, more generators and commercial humanisation require separate evidence. [Pangram 4.1 model card](https://www.pangram.com/research/model-card/pangram-4-1)

This contrasts with the controlled mixture test. At 10% inserted generated words in a mostly human passage, 10 of 17 submissions received an entirely Human label. A short excerpt that is fully generated and a small generated block surrounded by human prose are different inputs. The editorial stress test separately measures clarity edits and evidence-preserving edits. Together these results show why a review needs the text, the method and the source history. [Mixture and editorial results](stress-test-2.md)

Recreate the frozen corpus with `node benchmarks/authorship/prepare-short-bursts.mjs`. The dry plan `node benchmarks/authorship/pangram.mjs --cohort short-bursts --cap-cents 650` shows the cap without credentials or requests. Run `node benchmarks/authorship/reduce-short-bursts.mjs` only with the matching authorised local journal to regenerate the supplied public result. A private owner-consented example was scored separately and is excluded from this public corpus and these aggregate counts.
