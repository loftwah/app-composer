# Delivery channel

The integrator posts one public-safe update for each meaningful stage. Link the
owning issue or PR and describe what a person can now do. Keep issue state,
remaining limits and any required owner action accurate. [Release evidence #11](https://github.com/loftwah/app-composer/issues/11)

```sh
pnpm delivery:announce --file announcement.json
pnpm delivery:announce --file announcement.json --send
```

Inspect the dry run before sending. Use one transport per outcome. Reconcile an
uncertain send before retrying. The webhook belongs in the existing private
environment, and the report is safe to share only after checking its content.

## Stage and evidence

- `MERGED_TO_MAIN` records the integrated source and evidence.
- `DOCS_TOOLING_DONE` adds the focused check completed on main.
- `PRODUCTION_VERIFIED` requires the actual live source, production identity and
  a completed check of the affected behaviour.
- `BLOCKED` and `RELEASE_FAILED` state the observed problem and executable next action.

```json
{
  "stage": "DOCS_TOOLING_DONE",
  "title": "Validate delivery announcements",
  "summary": "The preview now identifies its release stage.",
  "commit": "0123456",
  "checks": ["Delivery channel tests passed"],
  "evidence": "https://example.invalid/release-receipt"
}
```

For a production receipt on #11, use this shape so Projects and Inbox can
read the release, its issues and the live check. Replace the example values with
the verified source, Worker and issue links. Keep the verification line plain
text and within 420 characters.

```markdown
### PRODUCTION_VERIFIED · Short description of the change

- Production serves [short SHA](https://github.com/loftwah/app-composer/commit/FULL_SHA) on Worker `VERSION`. [Owning issue](https://github.com/loftwah/app-composer/issues/1789)
- Verification scope · Describe the observed live check and its main limit.
```
