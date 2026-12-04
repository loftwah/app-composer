# Voice Engine for founder stories and scripts

4 December 2026 AEDT. Use the author archive for firsthand experience and the owning project for current facts. The archive surfaced a detailed record-shop story. The top name-search results supplied little about the three current product tasks in this pilot.

## Replay of the saved drafts

We checked all 14 available saved runs, including short runs and repeat outputs. This was a local replay against the saved draft, source list, index and Pangram response. We made zero provider calls.

| Check | Result |
| --- | ---: |
| Runs / distinct draft texts | 14 / 13 |
| Draft equals its saved source passages, joined in order | 12/14 |
| Draft equals the raw indexed passages, joined in order | 9/14 |
| Recorded Pangram input matches the draft after whitespace normalisation | 14/14 |
| Saved Pangram 4.1 verdicts | 12 Human, 2 Mixed |
| Median whitespace-delimited words / drafts under 50 words | 172 / 2 |

The reported 172-word Maestro draft and 226-word Shake Down origin both match the raw index and have saved Human verdicts. The Maestro draft lacks a closing beat. The Shake Down origin has names, a year and implementation details from the saved sources. The length reported by the old tool can differ from this table's whitespace count. Its reported 346-word store draft matches the saved source list, with three passages changed from the index during cleaning. Exact correspondence with text in the index establishes where the draft came from. Each included passage still needs authorship and reuse review. The index includes account exports and chat messages, where pasted text can sit next to original writing.

The old composer sends candidate text to external providers. Its source scan keeps a passage when the scan errors and falls back to the candidate list if no passage qualifies. Keep archive search and excerpt review local. Use the project’s existing review and detector route only on cleared, whole copy.

```sh
archive="$HOME/gits/app-composer/tools/voice-engine"
python3 benchmarks/authorship/replay-voice-engine.py "$archive/runs" "$archive/voice.sqlite3"
# Add --details for per-run metadata. Keep internal receipts local.
```

## Three writing jobs

We queried the top 20 FTS hits for each brief using the original retrieval tool and the name queries below. A literal marker is counted once if it appears in any of the results, case-insensitively. The marker check tells us whether current labels or mechanics are visible in those hits. It cannot rule out paraphrases or relevant material beyond the first 20 results.

| Brief | Archive query | Current product markers found | Existing extract → source-led draft |
| --- | --- | ---: | ---: |
| App Composer Get Ready walkthrough | `"maestro"` | 1/4 | 2/4 → 4/4 |
| LoftwahFM player sharing help | `"LoftwahFM" OR "Loftwah FM"` | 0/5 | 2/4 → 4/4 |
| SHOALSHOT Daily Tide walkthrough | `"shoalshot" OR "daily tide"` | 0/4 | 3/4 → 4/4 |

For Maestro the literal markers were “guestbook”, “hello”, “public example” and “try a demo”. For LoftwahFM they were “copy player link”, “copy builder link”, “download player page”, “serve the file” and “public catalogue”. For SHOALSHOT they were “copy daily tide invitation”, “midnight utc”, “same starting tide” and “shared tide is unavailable”. Only “hello” matched, in one passage. Run the same lookup with `python3 "$archive/retrieve.py" --db "$archive/voice.sqlite3" --limit 20 --json '"shoalshot" OR "daily tide"'`. Repeat with the other two queries and keep the results local.

The source-led comparison asks whether the draft explicitly answers four practical questions per job. Button names alone earn credit for identifying a control where the question asks for that control. Where the question asks what the control does or who it serves, give the reader the answer in the copy. We compared two existing Get Ready paragraphs, the Widget Builder button labels and help paragraph, and the Daily Tide sharing and briefing messages. This measures the sampled text. Surrounding UI, documentation and prior knowledge may answer more questions.

- **App Composer.** Can I see a reference greeting before I build? Where do I send the task? What can I change in my own source? How do I see that my copy is working? The new walkthrough ends on the creator's HTTPS address after changing the greeting. The footage still needs an actual creator-owned run. [Pinned Get Ready source](https://github.com/loftwah/app-composer/blob/8d923744/src/pages/ready.astro)
- **LoftwahFM.** Which link lets someone listen? Which link lets someone reopen the setup? How do I serve the downloaded HTML? Where does the audio come from? The existing help already answers the last two. [Pinned Widget Builder source](https://github.com/loftwah/loftwahfm/blob/b6dd47cab9e862fb02e9999e8de76b9d7d4ca0e0/src/components/widget/WidgetBuilder.tsx#L899-L935)
- **SHOALSHOT.** How do I get from a completed dive to the invitation? What can the recipient play? When does the link expire? What does the recipient see after expiry? The existing messages already answer the last three. The revised walkthrough follows the sender, then the recipient. [Pinned sharing panel](https://github.com/loftwah/shoalshot/blob/13610ad092f37fd32cdc266371477ea0fd49700b/src/app/react/ResultSharing.tsx#L188-L218) · [Pinned expiry and fallback checks](https://github.com/loftwah/shoalshot/blob/13610ad092f37fd32cdc266371477ea0fd49700b/tests/e2e-production/production-smoke.spec.ts#L261-L311)

The assisted drafts cover 12 of 12 questions, up from 7 of 12 in the sampled extracts. The same editor chose the questions, wrote the drafts and checked them. Treat this as a feasibility check. Reader preference, voice, actual task completion and the final draft detector results remain unmeasured. The drafts are editorial work in progress.

## Assemble and verify locally

Search with the existing `tools/voice-engine/retrieve.py` if you have the private index. Review each shortlisted excerpt in context. For current claims, record what you saw in the owning project. For founder narration, ask a question tied to an actual screen or object. “Open the first Composer project you used yourself. What were you doing by hand the night before?” usually gives the next draft a concrete scene to work with.

Create a private packet folder under the project's ignored `.private/` or another approved local location. Put each reviewed author excerpt in a UTF-8 text file. Record the actual source in `reference`. Use a question when you lack material for a beat. Here is a shape for `packet.json`.

```json
{
  "beats": [
    {
      "name": "The first build",
      "origin": "author",
      "reference": "Author interview, first answer, 00:42–01:03",
      "file": "first-build.txt",
      "sha256": "replace-with-sha256-of-first-build.txt"
    },
    {
      "name": "The first handoff",
      "question": "What could the next person change on their own?"
    }
  ]
}
```

```sh
shasum -a 256 .private/my-piece/first-build.txt
python3 benchmarks/authorship/voice-packet.py .private/my-piece/packet.json .private/my-piece/assembled
python3 benchmarks/authorship/voice-packet.py .private/my-piece/packet.json .private/my-piece/assembled --verify
```

Add `--require-complete` when every beat needs an author excerpt. The command prints the missing questions and fails before writing a draft. With `--verify`, it also requires complete coverage before checking the existing files.

The tool joins the excerpts in beat order, trimming only their outer whitespace. It makes no network calls. The receipt records source and draft hashes, declared attribution and missing beats. A matching receipt verifies assembly. The person preparing the packet still has to establish attribution and permission. If the author adds new material, create a new packet revision and keep the old one for comparison.

For the reader test, give both versions of each brief to readers in varied order with the treatments and scores hidden. Start with a practical question. “Which link would you send to a listener?” tests something a pleasant-sounding paragraph can still get wrong. Record correct answers, time to find them and a tie or preference on the existing editorial rubric. Have Dean supply the genuine author revision for the firsthand script, then time a full read against the footage. Use the [existing editorial and publication workflow](writing-workflow.md) for the final copy.
