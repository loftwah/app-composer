### Explain how much of Maestro an app needs · maestro/clarify-stack-choice · needs work

[Draft PR #1972](https://github.com/loftwah/app-composer/pull/1972) · 642c3e5e against 3a6c4a7e

**Hold for a homepage conflict.** Rebase and carry over the new copy by hand. Taking the draft side of the opening conflict would drop the prompt library button, editable starter, copy/reset controls, sculpture and shortcuts. Keep today’s controls and the noticeboard, tour and hosting links.

Visitors would see how Guestbook fits an existing frontend, where records and photos live and what ownership costs. Clarify that approval publishes to Guestbook and featuring a postcard on Linkarooie requires a separate choice. The copy adds no deployment, moderation or integration capability.

**Size** · 2 files · +22 −8 · app ████████ docs ██ · no test edits

| Area | Files | Lines | Change |
| --- | --- | --- | --- |
| Home | ProductHome.astro | +17 −7 | Metadata, opening, two more questions, pricing. Conflict at main lines 73–103. |
| Introduction | README.md | +5 −1 | Full stack, API, independence and cost. Merges cleanly. |

```mermaid
flowchart LR
  R[README.md] --> H[Creator Hub redirect]
  P[ProductHome.astro] --> H
  H --> G[Profile and guestbook record]
  G --> A[Add prompt]
  G --> J[Journey and ownership]
  style P stroke:#c33,stroke-width:3px
```

**Confidence** · High on conflict and scope. One commit since 3b66eaa5. Main’s five homepage checks pass. Substituting the draft component fails the sculpture and prompt checks. The old Creator Hub URL redirects to the release record. Use direct links and check #journey, #prompt-add and #own after rebasing.

**Risk** · Public homepage and onboarding. Rerun home-first-impression and the home-starter browser test, inspect mobile wrapping and focus, verify the linked prices and refresh the preview. No runtime, live pricing or deployed preview checked.
