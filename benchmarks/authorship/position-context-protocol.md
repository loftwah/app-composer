# Does a passage’s order change Pangram’s verdict?

Freeze all 17 eligible source families from Audit 1. Each has an archival PLOS passage and a local-model draft. Use their exact saved prefixes. At each of two total lengths (140 and 180 whitespace-delimited words) and two generated-word shares (10% and 25%), submit the same two blocks in both orders. Separate blocks with the same paragraph break. The location is the only change within each order pair. Comparing the two lengths holds the share fixed and changes the number of words in both blocks.

This yields 136 planned Pangram 4.1 scans across 17 matched source families. At 140 words, one order in each family and dose repeats an exact input from the original test. Run both orders in the same batch, and use the repeated inputs to describe any change between runs. Fix the submission order from SHA-256 before scoring. Use one request per exact input in this batch and retain every outcome.

## Outcomes

1. At 140 words and 10% inserted AI, compare the native Human label for the two orders within each source family. Report the counts of first-only, last-only, both and neither. Use an exact paired sign test on the discordant families as a descriptive reference.
2. Report the same counts at the other three length and share combinations. At each share and position, compare the labels between 140 and 180 words within family. Those are secondary comparisons. Use source families as the unit of comparison and report the raw count as well as the denominator.
3. Compare the original result and the fresh verdict for the 34 exact repeat texts. Summarise the native AI/Human/Mixed labels and the received AI plus AI-assisted shares, separately from the known generated span.

The study uses frozen English research prose and artificial joins. Its outcome concerns these 17 families and the returned service version. It does not estimate a population rate, test human editorial preference, or isolate a detector mechanism. A spend cap and reserve are checked before the first request.
