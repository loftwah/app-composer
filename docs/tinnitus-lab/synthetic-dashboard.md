# Synthetic rehearsal dashboard

Version 1 · Fictional fixtures only · [Public exercise](https://composer.loftwah.com/tinnitus-lab/care/) · [Study design](study-design.md)

## Six-week handoff

All 5 scripted paths reached review. The 4 challenged actions were blocked. A missing outcome counts as unknown even when the handoff is complete.

| Case | Steps | Blocked | Outcome available |
| --- | ---: | ---: | --- |
| standard | 6 | 0 | Fictional report |
| cancelled | 9 | 1 | Fictional report |
| ambiguous | 9 | 1 | Fictional report |
| withdrawn | 9 | 1 | Fictional report |
| missing | 8 | 1 | **Unknown** |

Every prefix including the initial and final states reopened exactly (46/46). Both incorrect roles were refused for every action at every prefix (1564/1564). The reviewer saw no report point. Clinic access matched the fictional consent and verification state at each prefix.

## Daily activity across three visits

| Fictional priority | First visit | Second visit | Third visit |
| --- | --- | --- | --- |
| Sleep | Uninterrupted evening routine | **No entry** | Harder to settle at bedtime |
| Conversation | Managed a quiet conversation | Group conversation took extra effort | **No entry** |
| Sound comfort | **No entry** | Left a noisy room early | Stayed for a quiet visit |

3 of 9 entries are missing. No score is assigned to a blank. These fixed cases cannot estimate treatment effects, clinical reliability or population rates.

## Replay keys

An exclamation mark identifies an attempted action that must be refused.

- **standard** · `request book agree check revise review`
- **cancelled** · `request book cancel !agree rebook agree check revise review`
- **ambiguous** · `request flag !guess clarify book agree check revise review`
- **withdrawn** · `request book withdraw !forward proceed agree check revise review`
- **missing** · `request book agree check revise no-reply !assume unknown`

Run `node labs/tinnitus-care/evaluate.mjs` from the repository root to reproduce this page. [Evaluation limits and prior failures](evaluation.md).
