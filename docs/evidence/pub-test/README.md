# The Pub Test

On 3 December 2026 AEDT, production served App Composer `27f129e59e43d3a60aa7a63f5e07ae32687adc92`. The public setup handoffs ask the agent to return the observed result and next step in the originating conversation. The redacted Get Ready report is available for optional review. Physical iPhone acceptance requires the configured phone agent and an authorised remote target to be exercised together on mobile data. That run is still blocked. [Acceptance issue](https://github.com/loftwah/app-composer/issues/1575) · [Current release receipt](https://github.com/loftwah/app-composer/issues/11#issuecomment-7352222261)

## What changed in the public journey

| Human action | Earlier behavior | Recorded result |
| --- | --- | --- |
| Find a browser check during one-time setup | At 393 × 659 CSS px, the action started 960 px down the guide. | The action starts 260 px down, 700 px earlier, with a 44 px target. The desktop control was at y=209 at 1280 × 800. Both keyboard runs reached the sample's Saturday hours. [Measured comparison](https://github.com/loftwah/app-composer/issues/1575#issuecomment-7347097420) |
| Hand an idea to the selected agent | The public handoff offered Copy and Markdown download. | A user-initiated device share now receives the same validated text. The recorded check used a stubbed chooser at narrow viewport width. [Handoff check](https://github.com/loftwah/app-composer/issues/1575#issuecomment-7337405358) |
| Return to an idea after reading a guide or trying browser practice | Following a new document could discard the in-memory idea and selected task. | Practice, first-agent setup and the free-first reference preserve the original form. The current Get Ready navigation stopped reloading the document in four desktop and phone-sized cases. [Navigation replay](https://github.com/loftwah/app-composer/issues/11#issuecomment-7350212803) · [Free-first replay](https://github.com/loftwah/app-composer/issues/11#issuecomment-7351331465) |
| Recover after sign-in or an interrupted setup | A recheck could reload the open report; an incomplete hostname could disable the read-only request. | The original report and draft stay open. The form selects the saved-progress recheck after sign-in, and that check is available with an unfinished hostname. The check scopes any target reading to the confirmed existing target. [Sign-in replay](https://github.com/loftwah/app-composer/issues/11#issuecomment-7350717896) · [Incomplete-address replay](https://github.com/loftwah/app-composer/issues/11#issuecomment-7351193182) |
| Read the result from the agent | The setup prompt instructed the person to bring a JSON report back to the website. | The served prompt asks for the result and one next action in the original chat. Verified releases should include a working URL, deployed source and observed check. The change removes one requested report transfer from the instructions. Agent compliance and actual transfers still need measurement. [Served prompts](https://github.com/loftwah/app-composer/issues/11#issuecomment-7352222261) |

The measured layout and interaction checks used viewport emulation, desktop Chromium, HTTP reads or a synthetic form, as identified in each receipt. Physical-phone capture time, mobile-data delivery time, the real-device share target, approval count and billed cost remain unmeasured.

## Local rehearsal of the first owned-app trial

On 3 December 2026 AEDT, a clean WebKit context at 393 CSS pixels opened the public Init form and downloaded two Hello specifications. Composer served [`eaa4743e`](https://github.com/loftwah/app-composer/commit/eaa4743eb87754d64ec68fc45f3d496e8d1d5a08). The rehearsal checked out [`b09cb883`](https://github.com/loftwah/app-composer-hello/commit/b09cb883b15bea812e50cb82d8a31e3eae321b7e), the source reported by the [maintained Hello reference](https://ready.loftwah.com/build.json).

Both downloaded JSON files passed the repository’s `init:hello` planning command for the same fictional target. The rehearsal applied each reviewed configuration to a disposable checkout, committed it locally and started the actual Hello Worker using Wrangler 4.158.0 in local mode. Each HTTP response contained the intended copy, and each local `/build.json` reported the matching Git revision.

| Scripted observation | First preview | Follow-up preview |
| --- | --- | --- |
| Useful result | **Book Swap at the Pub** said to bring a book on Saturday at 2 pm. | The same app moved the swap to 3 pm and added a meeting point by the front door. |
| Specification interaction and download | 74 ms | 43 ms |
| Local start to checked response | 731 ms | 618 ms |
| End-to-end interval measured by the rehearsal | 3,366 ms, including source checkout and browser start | 1,519 ms from starting the edit to checking the response |

These are observations from one scripted rehearsal on the development Mac. It made two local commits and no provider writes, and the temporary checkout was removed. The participant’s capture time, physical-phone interaction, remote execution, signed-out HTTPS publication, actual approval count and billable cost remain unmeasured.

## Run the three acceptance trials

Start each trial in the owner's existing phone agent conversation, with the phone on mobile data. At least one configured happy-path trial must reach a verified useful outcome entirely from the phone. Desktop intervention and manual prompt relay disqualify that run from phone-only acceptance. Confirm the intended account and the already authorised execution target before any changes. Existing provider sign-in, project selection and runner preparation count as one-time setup. Record them when they occur. The [mobile release desk profile](../../../benchmarks/cloudflare-composition/cases/real-product-profiles.json) covers the existing-project trial in more detail. [Remote executor decision and pilot gates](https://github.com/loftwah/app-composer/issues/772)

| Trial | Useful result to verify |
| --- | --- |
| One small owned Cloudflare app | Use a fictional brief, such as a public page for a club's opening hours. Open the final HTTPS page, try the requested behavior, and compare the served revision with the owner's source. Record whether the owner can ask for a small change in the same conversation. |
| One improvement to a maintained project | Start from an existing issue, make one bounded improvement and show the actual diff, result and exact receiving environment. Release through the project's existing workflow when authorised. Recheck the behavior and served revision from the phone. Preserve any approval or unresolved release state in the receipt. |
| Research to a shareable draft or media artifact | Start from a question or creative brief. Return an artifact the owner can open in the same chat, with the sources or asset provenance and one clearly described check. Publication requires its own authorisation. |

On one trial, observe a genuine interruption or exercise an approved failure on the supported disposable target. Record the failure, the exact state retained and how the person resumes or cancels from the same conversation. Compare identities before retrying to rule out duplicate results. Record what the run actually establishes about session expiry, least privilege, approval scope and redaction.

Log each human action, app or device switch, manual transfer, requested approval, retry and blocked step with its reason. Record capture time from start of input to send, first useful observation, verified outcome, elapsed time and measured cost. Leave unobserved metrics unknown. The issue proposes capture under 30 seconds and at most one material clarification when possible. The verified result needs a working link or artifact, the exact source where applicable, the observed check and the next action.

Keep any identifying data in the authorised private run record. Link public-safe evidence in [#1575](https://github.com/loftwah/app-composer/issues/1575). Record the successful phone interaction before making the demo and case study. The [Melbourne first-app session](../../melbourne-first-app-session.md) has its own laptop-based acceptance.
