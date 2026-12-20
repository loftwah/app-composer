# Compare a video with the creator’s own history

Use an authorised export with the creator’s ordinary videos, including weak ones. This local tool reads JSON and produces a private, keyboard-accessible comparison and its underlying observations. It makes no provider requests. Source links open the original site only when selected. Check those links before opening them. Nothing goes to a project or Studio automatically.

Run the synthetic example from this directory.

```sh
umask 077
folder=$(mktemp -d)
python3 -B -c 'import json, test_history; print(json.dumps(test_history.sample()))' > "$folder/sample.json"
python3 -B history.py "$folder/sample.json" "$folder/reports"
python3 -B -m unittest test_history
```

Open `index.html` in the printed directory. The small creator’s 150 plays divide by the median of 5, 10, 15, 20 and 25 plays. That gives 10×. The large creator’s 1,000 plays match their usual 1,000. Select the post number and expand the comparison to inspect every baseline source. In `report.json`, baseline indices start at zero. Visible post numbers start at one.

## Import contract

Keep real inputs and outputs in private storage. The synthetic example shows all required keys.

- Give the project, question, revision, coverage, inspection method and rights. Use timezone-aware ISO timestamps. The publication window includes the start and excludes the end.
- Set selection to `history` for ordinary history, `partial` for a clipped sample or `viral` to retain a winner-only selection without computing lift.
- Include 1–250 observations. Record the platform, stable creator key, native post ID, public HTTPS URL, source revision or evidence locator and publication time. Supply a stable content key shared between known reuploads. The tool cannot detect newly encoded copies from different asset IDs.
- Use a consistent metric definition, a nonnegative integer count or null, the capture time or null and a distribution label of `paid`, `organic` or `unknown`. A missing capture time prevents ordering observations for that post. Repeated captures remain inspectable. The latest count replaces earlier counts in calculations.
- Mark a withdrawn post with `revoked: true` and run a new revision. The local snapshot retains records for audit. For deletion requirements, remove affected data from the source and handle older private copies under the source’s retention policy. Offline reports cannot learn about subsequent changes.

## Reading the comparison

Each platform, creator, metric and distribution group stands alone. The first eligible publication of a known content key represents that cut. Each candidate needs five other eligible posts, each at least seven days old. This pilot threshold limits the effect of very recent posts and single examples. It has no statistical guarantee. A zero median cannot support a ratio. Unequal ages, unknown paid reach and incomplete history limit interpretation.

The directory name hashes the input and method. Repeat runs preserve the same files. A changed input gets a separate directory. Preserve source revisions with the report, and check current rights and corrections before carrying any observations into a new brief.
