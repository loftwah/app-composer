// Coverage only. Follow the current Share entry, never nearby or historical files.
import type { Media } from "./share-library.ts";
import { feedbackFilms } from "./share-films.ts";
import { appComposerTourMedia as tour } from "./app-composer-tour.mjs";
import { doomEdge } from "./doom-edge.mjs";
import { maestroAuthorship } from "./maestro-authorship.mjs";
import { tinnitusLabMedia } from "./tinnitus-lab.mjs";
import splice from "../data/broadcast-kit-edit-splice.json" with { type: "json" };
import womp from "../data/broadcast-kit-womp.json" with { type: "json" };
import back from "../data/broadcast-kit-back-cue.json" with { type: "json" };
import lock from "../data/broadcast-kit-lock-to-frame.json" with { type: "json" };
import talk from "../data/broadcast-kit-talkback.json" with { type: "json" };

type Companion = [path: string, role: string, expected?: string];
type Family = {
  version?: string;
  credit?: string;
  expected?: string;
  files?: Companion[];
  role?: string;
};

export function releaseCompanions(m: Media): Family {
  if (m.project === "broadcast-kit") {
    if (m.href === splice.share && m.file === splice.preview.path)
      return {
        credit: splice.licence,
        version: String(splice.revision),
        expected: splice.preview.sha256,
        role: "Preview",
        files: splice.masters.map((master) => [
          master.path,
          "Master · " + master.codec,
          master.sha256,
        ]),
      };
    const cue = [womp, back, lock, talk].find(
      (a) => a.share === m.href && a.master === m.file,
    );
    return cue
      ? {
          credit: cue.licence,
          version: cue.sourceRevision,
          expected: cue.sha256,
        }
      : {};
  }
  if (
    m.href === "/demo/examples/tool-call-race#short-film" &&
    m.file === "/media-studio/watch/tool-call-race-portrait-874c588d.mp4"
  )
    return {
      files: [
        ["/articles/tool-call-race/portrait-transcript.txt", "Transcript"],
      ],
    };
  const film = feedbackFilms.find(
    (f) => f.href === m.href && m.tags.includes(f.id),
  );
  if (!film) return {};
  const base = { version: film.revision };
  switch (film.id) {
    case "app-composer-tour":
      return {
        ...base,
        files: [
          [tour.captioned.url, "Captioned film"],
          [tour.subtitles.url, "Subtitles"],
          [tour.trailer.url, "Trailer"],
          [tour.short.url, "Social export"],
          [tour.artwork.url, "Artwork"],
          [tour.transcript.url, "Transcript"],
        ],
      };
    case "doom-edge":
      return {
        ...base,
        files: [
          [doomEdge.feature, "Download", film.revision],
          [doomEdge.short, "Social export"],
          [doomEdge.shortCaptions, "Social captions"],
          [doomEdge.transcript, "Transcript"],
          [doomEdge.gameplay, "Gameplay"],
        ],
      };
    case "tinnitus-lab":
      return { ...base, files: [[tinnitusLabMedia.transcript, "Transcript"]] };
    case "maestro-authorship":
      return {
        ...base,
        files: [
          [maestroAuthorship.transcript, "Transcript"],
          [maestroAuthorship.bundle, "Package"],
          [maestroAuthorship.pdf, "PDF"],
        ],
      };
    case "tool-call-race":
      return {
        ...base,
        files: [
          ["/articles/tool-call-race/feature-transcript.txt", "Transcript"],
        ],
      };
    case "depot-part-one":
      return {
        ...base,
        files: [
          [
            "/articles/depot-agent-feedback-loop/depot-transcript.txt",
            "Transcript",
          ],
        ],
      };
    case "depot-part-two":
      return {
        ...base,
        files: [
          [
            "/articles/depot-agent-feedback-loop/part-two/transcript.txt",
            "Transcript",
          ],
        ],
      };
    case "pippa-clip":
      return {
        ...base,
        files: [
          [
            "/media-studio/demos/pippa-clip-workflow-20261115.mp4",
            "Recording",
            film.revision,
          ],
          [
            "/media-studio/demos/pippa-clip-workflow-poster-20261115.jpg",
            "Poster",
          ],
          ["/media-studio/demos/pippa-clip-workflow-20261115.vtt", "Captions"],
        ],
      };
    case "after-hours-trim":
      return {
        ...base,
        credit: "After Hours by LoftwahFM",
        files: [
          [
            "/media-studio/demos/after-hours-audio-trim-phone-20261115.mp4",
            "Phone recording",
            film.revision,
          ],
          [
            "/media-studio/demos/after-hours-audio-trim-phone-poster-20261115.jpg",
            "Phone poster",
          ],
          [
            "/media-studio/demos/after-hours-audio-trim-20261115.mp4",
            "Desktop recording",
          ],
          [
            "/media-studio/demos/after-hours-audio-trim-poster-20261115.jpg",
            "Desktop poster",
          ],
        ],
      };
    default:
      return {};
  }
}
