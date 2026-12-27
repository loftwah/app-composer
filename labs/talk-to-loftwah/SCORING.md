# What did the caller hear?

Run `node labs/talk-to-loftwah/score.mjs < labs/talk-to-loftwah/fixture.json` from the repository root. The invented example has two sessions. One succeeds. Both cost credits, so the successful outcome costs six credits. The second caller gets no audible reply even though the model reports 100 ms.

For an approved trial, start a fresh file outside the repository. Keep one voice, model, device, connection and agent revision per file. Use `human-audio` only for observed human calls. The label comes from the observer. The script cannot verify it. Keep simulations and the example out of that file.

Give each session a different positive integer. Mark completion against a task you chose before the call. Enter one boolean per source you checked against the original. Leave the list empty if you checked none. Enter provider credits for the entire session or null if unknown. Any missing cost leaves credits per success unknown.

Measure milliseconds from the end of the caller’s utterance to the first audible reply. Enter null for no reply. Omit unmeasured turns rather than guessing. Keep interruptions separate and enter model timing only when available. The report uses nearest ranks and shows sample counts. A few calls cannot establish typical performance.

Keep consent records and review notes separate. The scorer reads standard input locally and reports aggregates. It has no fields for names, transcripts, recordings or phone numbers.
