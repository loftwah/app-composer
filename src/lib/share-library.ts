import { videoArchive, videoSources } from "./share-video-archive.ts";
import { tvMedia } from "./loftwah-tv.ts";
import { shorts } from "./share-shorts.ts";
import { closeMatches } from "./share-close-matches.ts";
import { captionMatch, type CaptionCue } from "./share-captions.ts";
import { workshop } from "./creator-hub-films.ts";
import {
  artworkCategories,
  artworkLabel,
  type ArtworkCuration,
} from "./share-gallery.ts";
import {
  artworkFiles,
  shareCollectionName,
  type CatalogueArtwork,
} from "./share-catalogue-asset.ts";
import {
  feedbackFilms,
  briefingAudioFeedback,
  studioFilmPath,
} from "./share-films.ts";
import { appComposerTourMedia } from "./app-composer-tour.mjs";
import { doomEdge, doomEdgePlayback } from "./doom-edge.mjs";
import { tinnitusLabMedia } from "./tinnitus-lab.mjs";
import { maestroAuthorship } from "./maestro-authorship.mjs";
import { advocate } from "./developer-advocate.mjs";
import { machines } from "./drum-machines.mjs";
import { bodyboarding } from "./bodyboarding.mjs";
import { tekz, films } from "./tekz.mjs";
import womp from "../data/broadcast-kit-womp.json" with { type: "json" };
import talk from "../data/broadcast-kit-talkback.json" with { type: "json" };
import back from "../data/broadcast-kit-back-cue.json" with { type: "json" };
import lock from "../data/broadcast-kit-lock-to-frame.json" with { type: "json" };
import splice from "../data/broadcast-kit-edit-splice.json" with { type: "json" };

// Browser metadata for exact released URLs. Unknown or replaced paths
// stay out of frame and duration filters until measured.
import playbackFacts from "../data/share-playback.json" with { type: "json" };

export interface Media {
  catalogueVersion?: string;
  release?: import("./share-release-kit.ts").ReleaseKit;
  transparency?: "opaque" | "transparent";
  posterEvidence?: import("./share-file-evidence.ts").ImageEvidence;
  lettering?: string;
  sha256?: string;
  editable?: string;
  alphaMasters?: typeof splice.masters;
  overlap?: { matched: string[]; missing: string[] };
  match?: {
    basis: "lettering" | "captions" | "metadata";
    text: string;
    fields?: string[];
  };
  width?: number;
  height?: number;
  seconds?: number;
  poster?: boolean;
  cue?: CaptionCue;
  recipe?: string;
  sourceLicence?: string;
  sourceManifest?: string;
  kit?: string;
  title: string;
  project: string;
  kind: "image" | "video" | "audio";
  category: string;
  detail: string;
  tags: string[];
  href: string;
  thumb?: string;
  file?: string;
  captions?: string;
  transcript?: string;
  credit?: string;
  cut?: (typeof workshop.cuts)[number];
  alt?: string;
  social?: boolean;
  filenames?: string[];
}

const playback: Record<string, [string, string]> = {
  "tool-call-race": [
    "/media-studio/watch/tool-call-race-feature-f7be2613.mp4",
    "/articles/tool-call-race/feature.vtt",
  ],
  "app-composer-tour": [
    appComposerTourMedia.film.url,
    appComposerTourMedia.captions.url,
  ],
  "doom-edge": [doomEdgePlayback.feature.url, doomEdge.captions],
  "tinnitus-lab": [tinnitusLabMedia.film, tinnitusLabMedia.captions],
  [maestroAuthorship.id]: [maestroAuthorship.film, maestroAuthorship.captions],
  "studio-social-kit": [studioFilmPath + ".mp4", studioFilmPath + ".vtt"],
  "studio-teaser": [
    "/media-studio/watch/media-studio-teaser-recut.mp4",
    "/media-studio/watch/media-studio-teaser-recut.vtt",
  ],
  "take-it-with-you": [
    "/brand/campaign/take-it-with-you-20261118.mp4",
    "/brand/campaign/take-it-with-you-20261118.vtt",
  ],
  "depot-part-one": [
    "/media-studio/watch/depot-built-for-the-way-we-build-now-20261129.mp4",
    "/articles/depot-agent-feedback-loop/depot-english.vtt",
  ],
  "depot-part-two": [
    "/media-studio/watch/depot-part-two-20261129.mp4",
    "/articles/depot-agent-feedback-loop/part-two/depot-part-two.en.vtt",
  ],
};
const posters: Record<string, string> = {
  "tool-call-race": "/articles/tool-call-race/feature-poster.jpg",
  "app-composer-tour": appComposerTourMedia.poster.url,
  "doom-edge": doomEdge.cover,
  "tinnitus-lab": tinnitusLabMedia.poster,
  [maestroAuthorship.id]: maestroAuthorship.poster,
  "take-it-with-you": "/brand/campaign/take-it-with-you-20261118.webp",
  "studio-teaser": "/media-studio/teaser-poster-20261117.jpg",
  "studio-social-kit": studioFilmPath + ".jpg",
  "depot-part-one":
    "/articles/depot-agent-feedback-loop/film-poster-20261129.jpg",
  "depot-part-two":
    "/articles/depot-agent-feedback-loop/part-two/thumbnail-primary.jpg",
};
const studio = new Set(["pippa-clip", "after-hours-trim", "paper-light"]);
const label = (s: string) =>
  artworkLabel(s.replace(/-20\d{6}[a-z]?$/, "").replaceAll("_", "-"));
const projectFor = (id: string) =>
  id.startsWith("studio-") || studio.has(id)
    ? "composer-media-studio"
    : id.startsWith("depot-")
      ? "depot"
      : ["tinnitus-lab", "doom-edge", "creator-hub"].includes(id)
        ? id
        : "app-composer";

export function publishedMedia(
  items: CatalogueArtwork[],
  edits: ArtworkCuration[],
): Media[] {
  const tags = new Map(edits.map((e) => [e.assetId, e.tags]));
  const artwork: Media[] = items
    .filter((a) => !a.hiddenFromGallery)
    .map((a) => ({
      title: a.title,
      project: shareCollectionName(a.assetId) || a.project,
      kind: "image",
      category: artworkCategories[a.category] || a.category,
      detail: a.description || a.alt,
      tags: [...new Set([...a.tags, ...(tags.get(a.assetId) ?? [])])],
      social: a.tags.some((t) =>
        ["social", "share poster", "banner"].includes(t),
      ),
      href: "/share/artwork/" + a.assetId,
      thumb: a.thumbnailUrl.replace("https://composer.loftwah.com/", "/"),
      alt: a.alt,
      kit: a.kitUrl ?? undefined,
      ...(a.original?.url === a.previewUrl ? {
        sha256: a.original.sha256,
        catalogueVersion: a.original.version,
      } : {}),
      width: a.original?.url === a.previewUrl ? a.original.width ?? undefined : undefined,
      height: a.original?.url === a.previewUrl ? a.original.height ?? undefined : undefined,
      file: a.previewUrl.replace("https://composer.loftwah.com/", "/"),
      filenames: artworkFiles(a).map((f) => f.url.split("/").pop()!),
    }));
  const albumFilms = new Map(tvMedia
    .filter(m => m.tags.includes("Music videos") && feedbackFilms.some(f => f.href === m.href))
    .map(m => [m.href, m] as const));
  const videos: Media[] = feedbackFilms.map((f) => ({
    title: f.title,
    project: f.id === "black-glass" ? "loftwahfm" : projectFor(f.id),
    kind: "video",
    category: "Films",
    detail:
      "detail" in f
        ? f.detail
        : "duration" in f
          ? f.part + " · " + f.duration
          : f.title,
    tags: [f.id],
    href: f.href,
    file: f.id === "creator-hub" || f.id === "setup-to-software" ? f.href : playback[f.id]?.[0] ?? videoSources[f.id],
    captions: playback[f.id]?.[1],
    thumb: posters[f.id],
    social: f.id === "studio-social-kit",
    ...(albumFilms.has(f.href) ? { ...albumFilms.get(f.href), title: f.title } : {}),
  }));
  videos.unshift(
    ...machines.map(m => ({
      title: m.name + " · Four bars at 92 BPM",
      project: m.project,
      kind: "video" as const,
      category: "Films",
      detail: m.detail,
      tags: ["drum machine", m.id, m.host, m.skin, m.kit, "drums", "finger drumming"],
      href: m.href,
      thumb: m.image,
      file: m.film,
      captions: m.captions,
    })),
    ...[advocate, bodyboarding].map((f) => ({
      title: f.title,
      project: f === bodyboarding ? "loftwah-pro-bodyboarding" : "app-composer",
      kind: "video" as const,
      category: "Films",
      detail: f.description,
      tags: ["feature"],
      href: f.path,
      thumb: f.cover,
      file: f.film,
    })),
  );
  for (const cut of workshop.cuts) {
    videos.push({
      title: "Creator Hub workshop · " + cut.name,
      project: "creator-hub", kind: "video", category: "Films",
      detail: "See how Mara’s ceramics profile links to a guestbook. Jules’s postcard appears after approval.",
      tags: ["linkarooie", "guestbook", "postcard", "profile"],
      href: workshop.source, file: cut.path + ".mp4", thumb: cut.path + ".jpg",
      width: cut.width, height: cut.height, seconds: 34.048,
      cut, credit: workshop.credit, transcript: workshop.transcript,
    });
  }
  videos.push({
    title: "Make the call · Spin",
    project: "spin",
    kind: "video",
    category: "Demos",
    detail:
      "Choose pizza and vegetarian food, add veggie pizza and spin the takeaway wheel.",
    tags: ["food", "wheel", "takeaway"],
    href: "/campaign/spin/wheel-demo-20261127e.mp4",
    file: "/campaign/spin/wheel-demo-20261127e.mp4",
    captions: "/campaign/spin/wheel-demo-20261127e.en.vtt",
    thumb: "/campaign/spin/wheel-demo-poster-20261127e.webp",
    social: true,
  });
  videos.push(
    {
      title: "Tool Call Race · Portrait",
      project: "app-composer",
      kind: "video",
      category: "Films",
      detail: "The first four runs in 41 seconds.",
      tags: ["tool-call-race", "short"],
      href: "/demo/examples/tool-call-race#short-film",
      file: "/media-studio/watch/tool-call-race-portrait-874c588d.mp4",
      captions: "/articles/tool-call-race/portrait.vtt",
      thumb: "/articles/tool-call-race/portrait-poster.jpg",
      social: true,
    },
    {
      title: bodyboarding.name + " · Short",
      project: "loftwah-pro-bodyboarding",
      kind: "video",
      category: "Films",
      detail: bodyboarding.description,
      tags: ["short"],
      href: bodyboarding.short,
      file: bodyboarding.short,
      thumb: bodyboarding.cover,
      social: true,
    },
    ...Object.entries(films).map(([cut, name]) => ({
      title: "Protektahz Live · " + label(cut),
      project: "protektahz-live",
      kind: "video" as const,
      category: "Films",
      detail: tekz.description,
      tags: [cut],
      href: "/media-studio/watch/" + name,
      file: "/media-studio/watch/" + name,
      thumb: tekz.cover,
      social: cut === "vertical",
    })),
    {
      title: splice.title,
      project: "broadcast-kit",
      kind: "video",
      category: "Transitions",
      detail: "A cut between two shots with a sound cue.",
      tags: ["stinger", "edit"],
      href: splice.share,
      thumb: splice.preview.poster,
      file: splice.preview.path,
      recipe: splice.masterRecipe,
      sourceLicence: splice.licence,
      sourceManifest: splice.sourceManifest,
    },
  );
  const sounds = new Map([
    [womp.id, "Two trombone hits for the pause after a line."],
    [talk.id, "A short mic handoff from the LoftwahFM rehearsal."],
    [back.id, "A short platter stop for the pause after a question."],
    [lock.id, "A relay click for the corrected Event Trays count."],
  ]);
  const audio: Media[] = [womp, talk, back, lock].map((a) => ({
    title: a.title,
    project: "broadcast-kit",
    kind: "audio",
    category: "Sound effects",
    file: a.master,
    seconds: a.durationSeconds,
    recipe: a.renderRecipe,
    sourceLicence: a.licence,
    sourceManifest: a.sourceManifest,
    detail:
      sounds.get(a.id) +
      " " +
      a.durationSeconds.toFixed(2) +
      " seconds · " +
      a.format,
    tags: [a.master.split("/").pop()!],
    href: a.share,
  }));
  for (const a of briefingAudioFeedback)
    audio.push({
      title: a.title,
      project: "app-composer",
      kind: "audio",
      category: "Briefings",
      detail: a.title,
      tags: ["briefing"],
      href: a.href,
    });
  // Keep the first screen varied without repeating a title or dropping the tail.
  const seen = new Map<string, number>();
  const mix = artwork
    .map((item) => {
      const position = seen.get(item.project) ?? 0;
      seen.set(item.project, position + 1);
      return { item, position };
    })
    .sort((a, b) => a.position - b.position)
    .map(({ item }) => item);
  for (let i = 0; i < videos.length; i++) mix.splice(1 + i * 6, 0, videos[i]!);
  for (let i = 0; i < audio.length; i++) mix.splice(8 + i * 15, 0, audio[i]!);
  return [...mix, ...shorts, ...tvMedia.filter(m => !albumFilms.has(m.href)), ...videoArchive(webFile)].map(measured);
}

function measured(item: Media): Media {
  const facts: Record<string, number[]> = playbackFacts;
  const values = item.file && facts[item.file];
  if (!values) return item;
  const [width, height, seconds] = values;
  return { ...item, width, height, seconds };
}

export function combinedMedia(published: Media[], files: Media[]) {
  const known = new Set(published.flatMap((m) => [m.href, m.file, m.thumb]));
  return [...published, ...files.filter((m) => !known.has(m.href))];
}

export function webFile(path: string): Media {
  const [, root = "", folder = ""] = path.split("/");
  const name = path.split("/").pop()!;
  const kind = /\.(mp4|webm|mov)$/i.test(name)
    ? "video"
    : /\.(wav|mp3|m4a|ogg|flac|opus|aac)$/i.test(name)
      ? "audio"
      : "image";
  let project =
    ["campaign", "articles", "creation"].includes(root) && !folder.includes(".")
      ? folder.replace(/-20\d{6}[a-z]?$/, "")
      : root;
  if (project === "spin-brand") project = "spin";
  if (project === "media-studio") project = "composer-media-studio";
  if (project === "depot-agent-feedback-loop") project = "depot";
  if (path.startsWith("/media-studio/watch/")) {
    project = name.startsWith("bodyboarding-")
      ? "loftwah-pro-bodyboarding"
      : name.startsWith("tekz-")
        ? "protektahz-live"
        : name.startsWith("depot-")
          ? "depot"
          : name.startsWith("doom-")
            ? "doom-edge"
            : name.startsWith("tinnitus-")
              ? "tinnitus-lab"
              : /^(app-composer|maestro-|developer-advocate)/.test(name)
                ? "app-composer"
                : project;
  }
  const demo =
    /^\/(campaign\/spin\/wheel|spin-brand\/demo\/takeaway)-demo-20261127[a-z]?\.mp4$/.test(
      path,
    );
  const videoPoster = demo
    ? path.replace("-demo-", "-demo-poster-").replace(".mp4", ".webp")
    : undefined;
  return {
    title: kind === "video" ? name : label(name.replace(/\.[^.]+$/, "")),
    project,
    kind,
    category: "Web files",
    detail: path,
    tags: [name.split(".").pop()!],
    href: path,
    file: path,
    thumb: kind === "image" ? path : videoPoster,
    social: /(?:^|[\/_-])(share|social|og|vertical|banner)(?:[\/_.-]|$)/i.test(
      path,
    ),
  };
}

export function fileProperties(m: Media) {
  return {
    transparency: m.alphaMasters?.length
      ? "transparent-master"
      : (m.transparency ?? "unknown"),
    editable: m.editable ?? null,
    reuse: "unknown",
    sourceTerms:
      m.sourceLicence?.startsWith("CC0-1.0 ") && m.sourceManifest
        ? "cc0"
        : "unknown",
  };
}

// Return text segments for both HTML and agent-facing matches. No query
// becomes HTML or a regular expression, including punctuation-only input.
export function matchParts(text: string, query: string, substring = false) {
  const clean = (s: string) => s.toLowerCase().replace(/[’']/g, "");
  const tokens = (s: string) =>
    s.split(/([\p{L}\p{N}]+(?:[’'][\p{L}\p{N}]+)*)/u);
  const terms = tokens(query)
    .filter((_, i) => i % 2 === 1)
    .map(clean);
  return tokens(text)
    .map((part, i) => ({
      text: part,
      hit:
        i % 2 === 1 &&
        terms.some((w) =>
          substring ? clean(part).includes(w) : clean(part) === w,
        ),
    }))
    .filter((part) => part.text);
}

const words = (s: string) => s.toLowerCase().replace(/[-_./]+/g, " ");
export function mediaPage(
  all: Media[],
  params: URLSearchParams,
  captions?: ReadonlyMap<string, CaptionCue[]>,
) {
  const get = (key: string) => (params.get(key) ?? "").trim().slice(0, 120);
  const query = words(get("q")).split(/\s+/).filter(Boolean);
  const project = get("project"),
    category = get("category"),
    tag = get("tag");
  const frame = get("frame"),
    duration = get("duration"),
    has = get("has");
  const where = get("where"),
    alpha = get("alpha"),
    editable = get("editable"),
    rights = get("rights");
  const properties = (m: Media) => {
    const props = fileProperties(m);
    if (
      alpha &&
      (alpha === "transparent"
        ? !["transparent", "transparent-master"].includes(props.transparency)
        : alpha !== props.transparency)
    )
      return false;
    if (editable && editable !== (props.editable ? "script" : "unknown"))
      return false;
    if (
      rights &&
      rights !== (props.sourceTerms === "cc0" ? "source-cc0" : "unknown")
    )
      return false;
    if (frame) {
      if (!m.width || !m.height) return false;
      const shape =
        m.width === m.height
          ? "square"
          : m.width > m.height
            ? "landscape"
            : "portrait";
      if (shape !== frame) return false;
    }
    if (
      duration &&
      (!m.seconds ||
        (duration === "short"
          ? m.seconds > 30
          : duration === "minute"
            ? m.seconds > 60
            : m.seconds <= 60))
    )
      return false;
    if (has === "captions") return !!m.captions;
    if (has === "kit") return !!m.kit;
    if (has === "recipe") return !!m.recipe;
    if (has === "cc0") return m.sourceLicence?.startsWith("CC0-1.0 ") === true;
    return true;
  };
  const candidates = all.filter(
    (m) =>
      (!project || project === m.project) &&
      (!category || category === m.category) &&
      (!tag || m.tags.includes(tag)),
  );
  function metadata(m: Media) {
    // Most candidates miss. Check the combined public fields before allocating
    // display labels, token sets and exact-field explanations for a hit.
    const combined = words(
      [
        m.title,
        m.project,
        label(m.project),
        m.kind,
        m.category,
        m.detail,
        m.credit,
        m.alt,
        m.file,
        m.kind === "video" && m.thumb ? "poster " + m.thumb : "",
        ...m.tags,
        ...(m.filenames ?? []),
        m.social ? "social" : "",
      ].join(" "),
    );
    if (!query.every((w) => combined.includes(w))) return;
    const fields: [string, string][] = [
      ["Title", m.title],
      ["Project", m.project + " " + label(m.project)],
      ["Type", m.kind + " " + m.category + (m.social ? " social" : "")],
      ["Description", m.detail],
      ["Credit", m.credit ?? ""],
      ["Alt text", m.alt ?? ""],
      [
        "File",
        [
          m.file,
          m.kind === "video" && m.thumb ? "poster " + m.thumb : "",
          ...(m.filenames ?? []),
        ].join(" "),
      ],
      ["Tags", m.tags.join(" ")],
    ];
    const pending = new Set(query);
    const used = fields.filter(([, text]) => {
      const field = words(text);
      let found = false;
      for (const term of pending)
        if (field.includes(term)) {
          pending.delete(term);
          found = true;
        }
      return found;
    });
    if (pending.size) return;
    return {
      basis: "metadata" as const,
      text: used.map(([, value]) => value).join(" · "),
      fields: used.map(([key]) => key),
    };
  }
  function picture(m: Media, description?: Media["match"]): Media | undefined {
    if (where === "captions") return;
    if (
      m.lettering &&
      (query.length || where === "lettering") &&
      where !== "metadata" &&
      (!query.length ||
        captionMatch([{ start: 0, text: m.lettering }], get("q")))
    )
      return { ...m, match: { basis: "lettering", text: m.lettering } };
    if (where === "lettering") return;
    return query.length
      ? description
        ? { ...m, match: description }
        : undefined
      : m;
  }
  const matches: Media[] = [];
  const posters: Media[] = [];
  const posterCandidates: Media[] = [];
  for (const m of candidates) {
    const description =
      query.length && (!where || where === "metadata")
        ? metadata(m)
        : undefined;
    if (m.kind === "image") {
      const found = picture(m, description);
      if (found && properties(found)) matches.push(found);
      continue;
    }
    const cues =
      m.kind === "video" && m.category !== "Web files" && m.captions && m.file
        ? captions?.get(m.captions)
        : undefined;
    const cue =
      cues && query.length && (!where || where === "captions")
        ? captionMatch(cues, get("q"))
        : undefined;
    const found =
      !!cue ||
      !!description ||
      (!query.length &&
        (!where ||
          where === "metadata" ||
          (where === "captions" && !!cues?.length)));
    const included = found && properties(m);
    if (included)
      matches.push(
        cue
          ? { ...m, cue, match: { basis: "captions", text: cue.text } }
          : description
            ? { ...m, match: description }
            : m,
      );
    if (m.kind !== "video" || m.category === "Web files" || !m.thumb) continue;
    const image = measured({
      poster: true,
      release: m.release, kit: m.release?.download,
      title: m.title + " · Poster",
      project: m.project,
      category: m.category,
      kind: "image",
      href: m.href,
      detail: m.detail,
      tags: m.tags,
      file: m.thumb,
      thumb: m.thumb,
      alt: m.title,
      width: m.cut?.width,
      height: m.cut?.height,
      ...m.posterEvidence,
    });
    posterCandidates.push(image);
    const poster = picture(
      image,
      query.length && (!where || where === "metadata")
        ? metadata(image)
        : undefined,
    );
    if (poster && properties(poster)) posters.push(poster);
  }
  // A caption never becomes poster text. Collapse variants of the same
  // poster and surface it in All when the lettering or pixel evidence won.
  const images = matches.filter((m) => m.kind === "image");
  const known = new Set(images.map((m) => m.file));
  for (const poster of posters) {
    if (known.has(poster.file)) continue;
    known.add(poster.file);
    images.push(poster);
    if (
      poster.match?.basis === "lettering" ||
      !matches.some((m) => m.thumb === poster.file)
    )
      matches.push(poster);
  }
  const counts = {
    all: matches.length,
    image: 0,
    video: 0,
    audio: 0,
    social: 0,
  };
  for (const m of matches) {
    counts[m.kind]++;
    if (m.social) counts.social++;
  }
  counts.image = images.length;
  const kind = get("kind");
  const found =
    kind === "image"
      ? images
      : matches.filter(
          (m) => !kind || (kind === "social" ? m.social : m.kind === kind),
        );
  if (get("sort") === "title")
    found.sort((a, b) => a.title.localeCompare(b.title));
  const pages = Math.max(1, Math.ceil(found.length / 36));
  const page = Math.min(pages, Math.max(1, parseInt(get("page"), 10) || 1));
  const suggestions =
    found.length || !query.length || get("moment") || get("source") === "files"
      ? []
      : closeMatches(
          [...candidates, ...posterCandidates],
          get("q"),
          where,
          (m) =>
            (!kind || (kind === "social" ? !!m.social : kind === m.kind)) &&
            properties(m),
          captions,
        );
  if (get("sort") === "title") suggestions.sort((a,b)=>a.title.localeCompare(b.title));
  return {
    suggestions,
    items: found.slice((page - 1) * 36, page * 36),
    total: found.length,
    counts,
    pages,
    page,
  };
}
