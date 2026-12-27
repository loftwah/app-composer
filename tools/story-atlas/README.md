# Follow a story into an edit

Start with the creator's authorised local catalogue. In the Writing Desk ask for an episode, a second source and a reason the dates might differ. Keep the original record identifiers and uncertainty. Select only material cleared for the same private workspace. The builder makes an offline view of those selections. It has no network service, login or upload step.

```sh
node tools/story-atlas/atlas.mjs my-workspace selection.json new-view.html
node --test tools/story-atlas/test.mjs
```

Keep the view in a private folder with the selected files. Anyone who can read the HTML can read the embedded records. The workspace check detects mixing inputs. It cannot grant permission or replace filesystem access controls.

```json
{
  "workspace": "my-workspace",
  "access": "private",
  "coverage": "One fictional exercise.",
  "leads": [{"title":"Late train","basis":"Check the timetable."}],
  "events": [{
    "id":"arrival", "time":"2025-02 · approximate", "place":"Unknown",
    "people":["Sky"], "title":"The empty platform",
    "fact":"Sky described the platform a month later.",
    "note":"The date comes from the timetable.",
    "sources":[{"workspace":"my-workspace","access":"private","label":"Note","note":"March entry","record":"No one else was there."}]
  }]
}
```

In People, select a name, then follow an event to its records. Places uses a schematic of the Indian Ocean. A known region can have a point in percentages from the left and top. Leave uncertain locations unpinned. Timeline filters on the leading year of the event. A later recollection keeps its own date in its source note.

Source entries may link a local file with `file`. Provide a sibling draft filename in `draft` and a description in `action` to continue into writing or [a photo game](../contact-sheet/README.md). Reopen the same file in the same browser for local corrections. Keep the original when making a new edition. Changes remain specific to a catalogue version. File storage depends on browser settings.
