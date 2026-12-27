# Video production

## Decide what the viewer should take away

Give the film one clear job. A platform introduction should explain who can
use App Composer, what they can make, how they bring their own agent and
accounts, and how they can return to improve the result. Select examples that
earn their screen time by showing a useful action and its result. Use the
official identity and make the story, framing and pace fit the destination.
[Product direction](../PRODUCT.md) · [Visual direction](visual-direction.md)

Use actual product interactions, source records and primary references.
Label an archive, example, experiment, conceptual diagram or roadmap item at
the point it appears. Verify the controls, commands, numbers and results the
viewer can read. Capture context for orientation and a deliberate crop for
the important detail. Check both with captions on. Reserve graphics and
motion for clarifying a relationship, directing attention or helping a
transition.

## Choose the tool for the shot

Keep the actual click and its result on screen. If the viewer needs help
spotting what changed, add a timed outline over the recording. Keep simple
trims, crops and audio work in the existing editor or FFmpeg.

- Use [HyperFrames](https://github.com/heygen-com/hyperframes) and its
  matching skills for editable HTML overlays, captions, diagrams and title
  sequences. Keep the HTML and local assets together. Run
  `hyperframes lint <folder>` and render at the project's frame rate.
  Check the cue against the spoken word in the exported frames. In the
  [Moss comparison](https://github.com/loftwah/app-composer/issues/1551#issuecomment-7459681108),
  shortening one outline by 0.4 seconds removed 12 frames at 30 fps
  while the other cues kept their timing.
- Use [Baku](https://github.com/anomalyco/baku) and its bundled skill for
  headless Blender work when the viewer needs to see depth, lighting or
  camera movement. Start a named session, save a separate `.blend` and
  inspect a still before rendering the range. Bring the rendered shot
  into the edit and keep labels editable. Close the session with
  `ba --session <shot> session.shutdown`.

Use these tools locally. Record the versions alongside the source and
export. Keep a working Remotion or FFmpeg edit when it already does the job.
Get permission before any upload, telemetry or paid generation.
Review the complete cut after replacing a shot.

## Keep the voice and edit separate

Default to voice-only. Music is opt-in for the specific video, and the latest
owner correction governs the final cut. For an explicitly requested
soundtrack, keep it on its own track, use rights-cleared material and check
the mix beneath the speech. Assemble voice-only exports when the owner
asks to remove music.

Use an approved clean take when available. If generating presenter footage,
use the authorised voice and look, keep the intended background and export
speech-only A-roll. Retain the isolated narration. Use the actual speech
as the edit clock and keep one active narration track. Align captions to the
read, check names and casing, and preserve natural speech and lip sync.
Use the measured runtime of the continuous read by default. Treat a stated
duration as approximate unless the owner requests an exact runtime. Preserve
the natural pauses without adding silence to reach a target duration. If the
owner requests a playback-speed change, keep the voice pitch and retime the
picture, captions and chapter markers together.
Keep connected questions and lists intact, and review the rendered opening
at normal speed for natural cadence before release.
Let the presenter orient the viewer and land the takeaway. Give technical
details and visible interactions the space they need at normal speed.

## Review and deliver the actual cut

Keep original footage, titles, artwork, editable timelines, audio stems,
caption timing and source and rights notes in the approved location. Retain
earlier versions and keep unpublished takes and production assets private.
Deliver the requested masters, cuts, captions, transcript and artwork with
enough source and instructions to revise the edit.

Review the rendered exports for pacing, branding, claims, readable crops,
caption timing, accessibility, playback, seeking and sync. Measure the final
audio and record whether a listening pass by ear took place. Apply concrete
corrections and carry authorised work through the existing delivery path.
Check the affected live page and media when publishing, then record the
result and any limits in the existing issue or PR. Use focused checks and
the project's existing permissions and release process.
[App Composer agent instructions](../AGENTS.md)

## Before the first render and the public handoff

Start from the current brief, related issues and the last accepted cut. Write
down the destination URL, intended formats, approved presenter and voice,
whether music is wanted, and what the audience should be able to do after
watching. Use the latest owner correction when it changes an earlier choice.
For an existing project, retain the accepted take and compare exact export
revisions. Provide a focused preview when an unresolved creative choice
benefits from one. Once the owner asks for delivery, carry the accepted
work through the final cut and the authorised publication.

The Maestro Pangram release exposed these repeatable failures:

| What went wrong | How to catch it before delivery |
| --- | --- |
| The outgoing presenter ended before the incoming graphic at 0:48.708. Three frames of a previous dark card appeared, followed by a blank light frame. The same timing error occurred at four more cuts. | Give presenter exits and incoming cards a shared boundary. List the actual visible shots from the edit timeline and flag unplanned runs shorter than half a second. Use source handles at the handoff, and inspect the exported frames on both sides of every flagged cut. Begin transitions on a fully composed graphic. |
| Screenshots appeared without enough setup, and emphasis boxes covered parts of the public posts. | Introduce the question before the cutaway. Give each shot one job and hold it long enough to read. For posts, preserve the supplied wording, author and source URL. Place captions and annotations outside the image. Check the final crop at normal speed and on a phone. |
| The companion read like an internal report, and the watch page buried the reason to press play. | Start the article with the disagreement and the result that changed the maker’s mind. Keep the film in the first screen on desktop and in the first scroll on a phone. Give every evidence image a clear reason to be there. Keep technical detail available without making readers work through it before they meet the story. |
| The rendered film and article were still on disk when the handoff implied that people could find them on the site. The older public research page had no player, Share still listed the film as upcoming, and the owning issues lacked a release receipt. | Keep a file preview labelled local. When publishing is authorised, put the player and downloads on the same public article, link that page from the existing audience entry points, and open the live URL signed out. Start playback, seek to a late section, and exercise the MP4 and share-pack downloads before posting a completion receipt. |
| We finished the cut while a decision-relevant follow-up was still sitting in the research plan. Viewers could not tell where the tested evidence ended. | Before paid rendering, map each result in the script to a completed receipt. Decide which unanswered questions affect the story. Run those tests first, or record their status and cut any unsupported line. Keep the approved master and date subsequent findings on the same article. |
| The handoff sent viewers to different URLs for the film, audit and writing benchmark. | Pick one public URL in the brief. Put the player, both summaries, evidence, tools and downloads there. Give technical sections direct anchors, and preserve existing bookmarks with redirects when consolidating. Test those links signed out on desktop and phone. |
| The article gave readers the detector findings and left the practical editing workflow in the research pack. | Before the final script and companion article, check the current brief and each new research drop against the cut and page. Record where each reader-facing promise is answered and which claims are still open. In this case the article needed the tested rewrite methods, the actual before-and-after, the reusable editing brief and the distinction between a detector verdict and reader preference. |
| The original narration had the more convincing timing, even though the newer take sounded cleaner. A line around “we set the test questions and kept the results” also needed a repair. The final shared cut still felt slightly robotic to the owner. | Compare a short render of the opening and one spoken transition at the intended delivery speed before generating the whole film. Listen for where one thought ends, the next starts and which words carry the point. Pick the take that sounds like the presenter. Check repaired joins by ear in the rendered cut. Use the older approved take as a reference when it helps. |

Check the first seconds for a clear spoken hook and an intentional frame.
Prepare a separate platform thumbnail with its own readable crop. Use the
same approved voice and music decision across export variants unless the
owner changes it. Confirm the outcome with the actual rendered picture and
audio, including language around section changes. For public evidence films,
accompany the film with the sources, results and limitations, a plain-language
and a technical summary, the transcript, the thumbnail and usable downloads.
Close the delivered work in its existing issue and identify unfinished research
or formats there. [Maestro film and article](https://composer.loftwah.com/share/authorship-research)


## What worked on the Pangram film

The owner preferred the timing and delivery of the original voice take. The
accepted 5:30 landscape cut used that voice at 1.20× with no background music.
The film opened on the public disagreement, showed what changed the maker’s
mind and let viewers inspect the underlying evidence. The original post
screenshots earned their place with spoken context and clean crops. The
in-player poster showed the presenter, and separate artwork served the social
preview. [Film release receipt](https://github.com/loftwah/app-composer/pull/1803)

One public URL worked as the share destination once it held the film, both
summaries, the practical guide, the benchmark and the current downloads.
The owner shared the film and said the delivery still felt slightly robotic.
For the next film, carry the voice comparison into the first review. Keep
any applicable AI disclosure brief and place it where viewers need it. In this
film, disclosure was part of the story about authorship.
[Public report](https://composer.loftwah.com/share/authorship-research) ·
[One-page release](https://github.com/loftwah/app-composer/pull/1811) ·
[Practical guide and research coverage](https://github.com/loftwah/app-composer/pull/1812)
