# Tinnitus Lab presentation review

4 December 2026 AEDT · [Presentation](https://composer.loftwah.com/tinnitus-lab/) · [Original brief and acceptance](https://github.com/loftwah/app-composer/issues/1526#issuecomment-7346106629)

## Film

Checked the public MP4 against the local release master. Both had SHA-256 `f18e5dae37d750933c091b6ee123931745e3e04b8962e74ba4012b72554b5292`. Reviewed the 155.8-second cut from start to end using frames sampled every three seconds, the shot list, measured silence and levels, and a complete independent local Whisper transcription of the audio. This was a technical and editorial review, with machine transcription as the speech check.

| Check | Observation |
| --- | --- |
| Pacing | First working screen at 0:46.68. The film returns to Dean for about 36 seconds after 1:52.96. The end card has about 4.6 seconds after the last speech. Five chapter links give viewers a direct route to the working screens and the safeguards discussion. |
| Audio | Integrated loudness −17.4 LUFS. Peak −3.2 dBFS. The longest silence within the speech sequence was 0.76 seconds at the −33 dB threshold. |
| Captions | 50 cues in the embedded track, SRT and WebVTT. Both sidecars have identical wording and timings. The embedded wording matches. Offline speech recognition matched 99.6% by normalised token-sequence similarity. Its only wording difference was rendering “gun fired” as one token. |
| Product footage | The night guide and CBT choice, fictional report and source table, sourced Spanish text, note approval and export, silent hearing replay and proposed roadmap still have public equivalents. The brief landing-page shot at 1:37.32 shows the earlier layout. The end card still lands on the current project. |
| Claims | The film presents a fictional workbench and a proposal for future care support. The Australian service and urgent-care references match the published provider and public guidance. [Hearing Australia telehealth](https://www.hearing.com.au/adult-hearing-services/telehealth-services) · [DVA pilot](https://www.dva.gov.au/news/latest-stories/tinnitus-treatment-and-support-how-early-intervention-can-make-a-real-difference) · [healthdirect hearing loss](https://www.healthdirect.gov.au/conditions/ear-diseases/hearing-loss) |

## Playback defects found

- At 1:16.28, one frame of the previous landing page appeared between Dean and the appointment note. The corrected master replaces that frame with the adjacent presenter frame and places the chapter jump at the workbench cut, 1:16.32. The runtime and total frame count are unchanged. Stream hashes confirm identical narration and embedded captions. The revised MP4 is `eee130ea811eb651a0394e08394d82d214ab32a7bebf968c3bafff82586d3d22`. The original master remains addressable by its original URL.
- A choice selected before the CBT script attached left Continue disabled. The walkthrough now reads the selected answer when it starts, so the feedback and Continue button reflect the choice already on screen.

## Brief coverage

| Original outcome | Evidence and remaining acceptance |
| --- | --- |
| Video, article, four audiences, artwork, sharing | Live film, captions and transcript, article and role summaries, artwork, diagrams and a silent workbench short. The older podcast adaptation is a script. [Current assets](presenter-handoff.md) · [Original launch handoff](launch-handoff.md) |
| Public research and tools | Night guide, fictional CBT, exact synthetic values, local note and report exports, education review, and a six-week rehearsal with withdrawal, refused actions and missing follow-up. Source-traceable import and a unified care record remain open. [Evidence register](README.md) · [Rehearsal protocol](care-pilot.md) |
| Clinical privacy, audio and deployment | Public work is fictional. The hearing replay stays silent and the separate bench is local research. An approved private deployment, access and retention testing with real records, device safety and intended-purpose review remain open. [Deployment and clinical gates](australian-deployment.md) |
| Comparative evaluation and operational proof | Browser measurements, provider capability research, fictional replay and the recorded agent run are available. Structured versus checklist timings with independent clinic staff, patient outcomes, organisation analytics and a second operator’s end-to-end deployment proof remain open. [Product benchmark](competitive-benchmark.md) · [Evaluation register](evaluation.md) |

[Research epic #1526](https://github.com/loftwah/app-composer/issues/1526) owns the remaining acceptance.
