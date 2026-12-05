# Voice engine

Corpus-native retrieval and a cut-only edit gate. The model may select and order Dean's sentences. It may not rewrite them.

## What is here

| File | Use |
|---|---|
| `retrieve.py` | Search the local FTS index |
| `compose.py` | Extractive assembly for a brief |
| `edit.py` | Cut-only edit with source and fact gates |
| `test_edit.py` | Regression test for the Nine Publishing case |
| `profiles.py` | Format profiles, including `spoken` |
| `build_index.py` | Build the main index from X, LinkedIn, ChatGPT, YouTube and seeds |
| `build_spoken_index.py` | Build a clean solo-speech index |
| `tests/fixtures/` | The human source and the corrupt draft |

The private index (`voice.sqlite3`), the corpus and the runs are not committed. They stay local and in the private R2 bucket.

## Cut-only edit

```sh
python3 edit.py \
  --source tests/fixtures/nine-publishing-source.txt \
  --brief "Cut to 250 words for a LinkedIn post. Keep the facts." \
  --target-words 250 \
  --require "Nine Publishing" --require "test the function" \
  --forbid "Dean's Nine Publishing" --forbid "populated a database" \
  --out runs/edit-nine
```

The editor may only select whole sentences from the source. The gate rejects any output sentence that is not in the source, any new entity or number, and any missing or forbidden term.

## Test

```sh
python3 test_edit.py
```

Expected:

```
PASS  cut-only edit: 270 words, 100% exact source
PASS  short cut: 121 words
PASS  corrupt draft rejected: new entity, missing fact, forbidden phrase, 0% source
```

The cut-only edit was scored by Pangram 4.1 as **Human 100%, AI 0, humanizer 0**. A short, fact-wrong paraphrase also passed Pangram, so the source/fact gate is mandatory.

## Build the index

The inputs are private. Point the builder at your local copies:

```sh
python3 build_index.py \
  --x <x.jsonl> --linkedin <linkedin.jsonl> --chatgpt <chatgpt.jsonl> \
  --youtube <youtube.jsonl> --seed <seed.txt> --out voice.sqlite3
```

```sh
python3 build_spoken_index.py --youtube <youtube.jsonl> --seed <seed.txt> --out voice-spoken.sqlite3
```

## Search

```sh
python3 retrieve.py "cloudflare workers" --limit 10
python3 retrieve.py "first pull request" --db voice-spoken.sqlite3 --limit 10
```

## Why cut-only

A paraphrase of an AI draft keeps the draft's structure and mistakes. A detector can still read it as AI. Cutting Dean's actual sentences keeps the voice and the facts, and it is the only path that scored Human after an edit.
