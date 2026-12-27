# React state ownership

Reviewed 6 November 2026 for
[#402](https://github.com/loftwah/app-composer/issues/402). Composer's admin
surfaces use local React state heavily and that is not a defect. The rule is
ownership: an authenticated server record is the authority for anything the
owner did not type into the current form.

## Decision table

| Kind of value | Owner | Where it lives | Examples |
| --- | --- | --- | --- |
| Form draft the person is editing | The current component | `useState` (or a controlled field) | Settings text, link editor fields, share-card image draft |
| Disclosure, filter, tab, page size | The current view | `useState` | Hidden-items toggle, order filter, visible count |
| Ephemeral feedback | The current action | `useState` | "Saving…", "Saved", validation message |
| Selection intent | The current view | local state plus the URL when it should survive reload | Selected app, order, workspace hint |
| Derived value | Nobody new | Compute during render | Counts, filtered lists, labels |
| Authenticated server record | EmDash / the app Worker | Fetched into state, never edited as if it were the store | Orders, stacks, resource inventory, mini-app snapshots |
| Cross-page preference | The person | Existing versioned browser storage | Theme, assistance level, readiness progress |
| Effectful workflow | The server workflow record | Existing persisted runs and receipts | Inbox journey, notifications, releases |

The [state guard](../scripts/state-ownership.mjs) catches missing protection in admin components.
[Examples](../tests/state-ownership.test.mjs) cover a stale response and a local draft.
A ref can serve other purposes. During review, check that a late response cannot
overwrite a newer selection or an unsaved edit.
