# Voice engine

This folder holds the original corpus-native experiments. Start with [Loftwah Brain](/Users/deanlofts/gits/just-stuff/writing-desk/brain/README.md) for local archive search and the [Writing Desk](/Users/deanlofts/gits/just-stuff/writing-desk/README.md) for reviewed exact excerpts, drafting and publication review. Saved Pangram results describe the exact inputs in the recorded runs.

**Corpus:** 213,868 passages.

| Source | Records | What it is |
|---|---:|---|
| X | 112,300 | Full posts and replies, 2013–2026. The best unfiltered voice source. |
| ChatGPT | 96,890 | Your user messages, 2023–2026. Facts, thinking, some long-form. |
| LinkedIn | 3,634 | Shares and comments. Professional voice. |
| YouTube | 970 | Tech talks, demos and streams from the Loftwah Tech Videos playlist and the Dean Lofts channel. 185 solo passages are clean voice; 785 mixed passages are for facts. |
| Seeds | 74 | The 2020 bio, the voiceover interview answers, the pilot, and the 2018 OpenUni assignment, notes and exam answers. |

**Index:** `voice.sqlite3`, 169 MB, FTS5. The source ZIPs stay in R2; only the text is local.

---

## What the experiment does

The prototype retrieves passages, filters candidates, asks FAL to select or order them, and assembles the result. Extractive mode with transitions off preserves selected text as held in its source list. An optional Pangram scan scores the cleared input. Model-assisted curation, verified authorship and an editorial acceptance are separate observations.

## Profiles

`--profile` sets the default length and the beats the curator fills.

| Profile | Default words | Beats |
|---|---:|---|
| `x_post` | 180 | Hook, Point, Example, Close |
| `x_thread` | 420 | Hook, Point 1, Point 2, Point 3, Close |
| `linkedin` | 240 | Hook, Story, Lesson, Close |
| `social` | 160 | Hook, Point, Example, Close |
| `script` | 320 | Hook, Origin, What it is, Proof, Close |
| `origin` | 320 | Hook, Before, The build, What went wrong, What I learned, Close |
| `story` | 350 | Hook, Scene, Turn, Lesson, Close |
| `case_study` | 500 | Context, Problem, Build, Result, Lesson |
| `podcast` | 800 | Intro, Story, Point, Counterpoint, Close |
| `article` | 900 | Lede, Context, Evidence, Complication, Resolution |
| `meeting` | 400 | Context, Decisions, Actions, Open questions |
| `email` | 180 | Greeting, Point, Detail, Ask, Close |
| `landing` | 260 | Hook, Problem, Proof, Offer, Close |
| `spoken` | 500 | Hook, Scene, Detail, Point, Close |

## Cut-only edit

The humanizer failure came from polishing an AI draft. The draft's structure and mistakes survived, and Pangram still read it as AI. The fix is a cut-only edit against the human source:

```sh
python3 edit.py --source tests/fixtures/nine-publishing-source.txt \
  --brief "Cut to 250 words for a LinkedIn post. Keep the facts." \
  --target-words 250 --out runs/edit-nine
```

The editor may only select whole sentences from the source. It cannot rewrite a sentence, invent a transition or add a fact. The gate rejects any output sentence that is not in the source, any new entity or number, and any missing or forbidden term. The test also checks the corrupt draft:

```sh
python3 test_edit.py
```

Current result: 270 words, 100% exact source, gate pass. Pangram 4.1 scored it **Human 100%, AI 0, humanizer 0**.

The corrupt fixture also scored Human 100% on Pangram, but the source/fact gate rejected it on `Dean's Nine Publishing`, `populated a database`, and the missing `test the function`. Pangram alone is not enough; the fact gate is mandatory.

This is deliberately narrower than a humanizer. It can shorten, reorder and select. It cannot improve grammar or combine sentences. That is the trade: the voice and the facts stay exact. Model-assisted selection can come later behind the same gate.

## Fidelity dial

`fidelity.py` measures how much of a draft is exactly Dean's text, separately from whether it reads well.

```sh
python3 fidelity.py \
  --draft piece.md \
  --dean-source dean-source.txt \
  --ai-source ai-source.txt \
  --dial 90 --min-quality 70 --check
```

- **fidelity 0–100** — exact Dean words / total words. An exact sentence from an AI-assisted source scores 0.
- **band** — Verbatim (100), Extractive (85–99), Framed (60–84), Co-written (30–59), Generated (0–29).
- **quality proxy 0–100** — rhythm, repetition, long sentences, stock AI connectors in non-Dean text, required terms.
- **overlap** — words that appear in both source packets. `--strict-overlap` treats them as ambiguous.
- **duplicates** — a repeated sentence fails the quality gate.

Exactness includes meaningful operators and signs (`!=` is not `==`, `-5` is not `+5`), and a number claim must keep its qualifier (`local simulation`, `fixture`, `expected`). The source gate now rejects a changed operator, a changed sign and a dropped qualifier.

A high fidelity score does not excuse a low quality score. A smooth AI lesson cut can score 0 fidelity and 100 quality. The dial is a policy; the quality proxy is a warning; the human read is still required. `--min-quality` and `--require` now affect the exit code, not just the printed report.

```sh
python3 test_fidelity.py
```

Full rules: `/Users/deanlofts/gits/just-stuff/voice-system/FIDELITY.md`.

## Spoken index

The Loftwah Tech Videos playlist was added on 5 December 2026:

- 19 videos, 142,210 transcript words, 784 timed passages.
- `voice.sqlite3` includes all of them; use `--source youtube --kind solo` for clean voice.
- `voice-spoken.sqlite3` has only the 185 solo passages (34,228 words) plus the seeds.

```sh
python3 retrieve.py "first pull request" --db voice-spoken.sqlite3 --limit 10
python3 retrieve.py "cloudflare" --source youtube --kind solo --limit 10
```

The mixed passages are interviews, panels and group streams. They are useful for facts and stories, not as a clean voice sample.

## Results

| Brief | Profile | Words | Pangram | Clean |
|---|---|---:|---|---|
| Shake Down Records store | script | 346 | Human 100% | yes |
| Shake Down origin | origin | 226 | Human 100% | yes |
| Why Maestro exists | script | 172 | Human 100% | yes |

Both were assembled from X posts, LinkedIn, the interview answers and the 2020 bio. The Shake Down piece is the strongest because the corpus has a long, specific interview answer. The Maestro piece is clean but short because the corpus has less coherent long-form on Maestro.

The 2018 OpenUni assignment adds a real long-form academic sample. The Loftwah Tech Videos transcripts add 142,210 words of spoken material, with 184 clean solo passages in `voice-spoken.sqlite3`.

**This is the honest limit:** the system is as good as the corpus. X is excellent for short-form voice. Long-form scripts need more long-form human writing.

---

## Current commands

```sh
loftwah-write brain find 'Shake Down Records' --limit 12 --min-chars 800
loftwah-write brain context --project maestro --work writing
```

For example extraction, use a local reviewed writing packet. Keep source provenance and missing beats with the assembled copy. Review it by reading it as the audience will receive it.

The prototype `compose.py` sends selections to FAL. It requires `--approve-remote` and a separate, explicitly cleared index. The default mixed index is refused. Pangram source scans and final scans are separate opt-ins. Model and detector output can still be wrong. Use the owning project's release process for editorial approval.

## The limit, and how to raise it

Short-form X and LinkedIn pieces: strong. Long-form flagship scripts: thin, because the corpus has fewer coherent long-form passages.

To make it better, add human long-form:

1. **Old blog posts, articles, docs and emails you wrote yourself.** Not AI drafts.
2. **Voice memos or interviews, transcribed.** Spontaneous speech is human. A 10-minute interview gives ~1,500 words of your voice.
3. **X threads.** A thread is a coherent multi-post passage. We can reconstruct them if needed.
4. **Google Takeout Blogger / Keep.** The archive inventory says these are available but not downloaded. Blogger would add long-form.
5. **LinkedIn messages.** Restricted; available with `--include-restricted`, but privacy-sensitive. Not used by default.

Add the text to the index, rebuild, and the same brief will produce a longer, more coherent draft.

---

## The rule for exact excerpts

Check who wrote the excerpt and whether it can be reused. Record its source bytes and the version being prepared. Use the author's words for firsthand claims and ask for missing beats. For product facts use current project evidence. A Pangram result is an editorial input under the existing publication rules.

## Files

| File | Use |
|---|---|
| `corpus_export.py` | Export X/LinkedIn from the private archive index. |
| `parse_tweets.py` | Parse X `tweets.js` parts to JSONL. |
| `parse_linkedin.py` | Parse LinkedIn Shares/Comments to JSONL. |
| `parse_chatgpt.py` | Extract only user messages from the ChatGPT ZIP. |
| `build_index.py` | Build the FTS5 index. |
| `retrieve.py` | Search the corpus. |
| `compose.py` | Retrieve, curate, assemble, judge, scan. |
| `voice.sqlite3` | The compact 212k-passage index. |
| `runs/` | Drafts, plans, scans, gaps. |


---

## Backup

Private R2 bucket: `loftwah-personal-data-archive`

Prefix: `voice-engine/2026-12-04/`

| Object | Size | What it is |
|---|---:|---|
| `voice-engine-full.zip` | 104.6 MB | Code, 212k-passage index, X/ChatGPT/LinkedIn corpus, seeds, docs, manifest |
| `voice-engine-code.zip` | 85 KB | Code and docs only; no private corpus |
| `MANIFEST.json` | 1.4 KB | Version, counts, profiles, acceptance criteria |
| `SHA256SUMS.txt` | 176 B | Checksums for both zips |

Full zip SHA-256: `03640f4b772afc16e9fb1e76b6cb21c87a4ee6f1f9a9e6b18d646e4be4cd5eea`
Code zip SHA-256: `e33da9d67efa17de8a88de7217b711974e131623a3ba799e3e716e4f6a4394f3`

Restore:

```bash
cd ~/gits/just-stuff/my-data/loftwah-archive
npx wrangler r2 object get --remote \
  loftwah-personal-data-archive/voice-engine/2026-12-04/voice-engine-full.zip \
  --file voice-engine-full.zip
unzip voice-engine-full.zip -d voice-engine-package
```

The full package contains private writing. Keep it in the private bucket.

### Check a shortlist against the X archive

Use the original X extraction for this check. A database made from the
shortlist can test the pack's format. It cannot establish provenance.

```sh
python3 tools/voice-engine/verify_social_sources.py selected-posts.jsonl x.jsonl
```

The selection takes `url`, `date` and `text`. The extraction takes the same
fields plus the original numeric `id` (optionally prefixed with `x-`), `source: "x"` and the archive's
`kind`. The check matches a unique permalink, the corresponding numeric status ID,
the recorded calendar date and text after folding whitespace as the voice index does. Only rows marked as posts can pass. The check relies on the
source classifications for replies, quotes and reposts. The JSON receipt includes both file
hashes, counts by archive kind and any failed selection line numbers. It leaves
out post text, authors and URLs. A match establishes that the row is present in the supplied
extraction. Use a separately obtained export to establish its origin, and
review authorship, AI assistance and permission to reuse it separately.
