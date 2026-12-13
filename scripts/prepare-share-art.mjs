// MIT. Local art direction and export for finished Share compositions.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const formats = {
  wide: [
    1600,
    900,
    "16:9",
    "Let the action travel sideways. Leave room for the reaction and its cause in the same glance.",
  ],
  link: [
    1200,
    630,
    "40:21",
    "Use a strong horizontal silhouette and a short read for a 300px link card.",
  ],
  square: [
    1080,
    1080,
    "1:1",
    "Give the main action a single strong shape. Balance the lettering around that shape.",
  ],
  feed: [
    1080,
    1350,
    "4:5",
    "Build a top-to-bottom reading order. Keep the setup, action and payoff within one phone viewport.",
  ],
  story: [
    1080,
    1920,
    "9:16",
    "Compose the complete poster inside the middle 66% of the portrait. The top 17% and bottom 17% stay blank background. Put the bottom line directly under the action, clear of the bottom band.",
  ],
  photo: [
    1500,
    1000,
    "3:2",
    "Use the extra height for the material and the action. Keep the title and the important detail visible together.",
  ],
  poster: [
    1000,
    1500,
    "2:3",
    "Compose a top-to-bottom reading order and leave breathing room around the type and the whole subject.",
  ],
  panorama: [
    1434,
    600,
    "2.39:1",
    "Use the long field to carry one action across the frame. Keep the title, credit and focal action clear of both ends.",
  ],
};
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const printJson = (value) => JSON.stringify(value, null, 2) + "\n";

function required(value, name) {
  if (typeof value !== "string" || !value.trim())
    throw Error(`Supply ${name}.`);
  return value.trim();
}

function stableId(value, name) {
  if (typeof value !== "string" || value.length > 180 || !slug.test(value))
    throw Error(`Use a lowercase slug for ${name}.`);
  return value;
}

function makePlan(brief, options) {
  const campaign = stableId(brief.id, "brief.id");
  const project = required(brief.project, "project");
  const audience = required(brief.audience, "audience");
  const outcome = required(brief.outcome, "outcome");
  const baseline = required(brief.baseline, "baseline");
  const destination = required(brief.destination, "destination");
  const identity = required(brief.identity, "identity");
  const evidence = required(brief.evidence, "evidence");
  const sourceReference = brief.reference && {
    source: required(brief.reference.source, "reference.source"),
    role: required(brief.reference.role, "reference.role"),
  };
  if (!Array.isArray(brief.lettering)) {
    throw Error("Supply lettering in reading order.");
  }
  // Keep the working deep link for the handoff. The print carries only the public host.
  const lettering = brief.lettering.map((line) =>
    required(line, "each line of lettering").replace(
      /(?:https?:\/\/)?\b((?:maestro|composer)\.loftwah\.com)\b(?:[/?#]\S*)?/gi, "$1",
    ),
  );
  if (!Array.isArray(brief.directions) || brief.directions.length < 2) {
    throw Error("Supply at least two distinct directions.");
  }
  const directions = new Map();
  for (const direction of brief.directions) {
    const id = stableId(direction.id, "direction.id");
    if (directions.has(id)) throw Error(`Duplicate direction ${id}.`);
    directions.set(id, direction);
  }
  const selected = options.direction
    ? [[options.direction, directions.get(options.direction)]]
    : [...directions];
  if (!selected[0][1]) throw Error(`Unknown direction ${options.direction}.`);
  if (Boolean(options.direction) !== Boolean(options.anchor)) {
    throw Error("Use --direction and --anchor together for format variants.");
  }
  const targets = [
    ...new Set(
      (options.formats ?? (options.direction ? "square,feed,story" : "wide"))
        .split(",")
        .map((format) => format.trim()),
    ),
  ];
  if (targets.some((target) => !Object.hasOwn(formats, target))) {
    throw Error(`Use formats from ${Object.keys(formats).join(", ")}.`);
  }
  const jobs = selected.flatMap(([id, direction]) => {
    const hypothesis = required(direction.hypothesis, `${id}.hypothesis`);
    const scene = required(direction.scene, `${id}.scene`);
    const treatment = required(direction.treatment, `${id}.treatment`);
    return targets.map((format) => {
      const [width, height, ratio, composition] = formats[format];
      const prompt = [
        `Create one finished ${ratio} ${format} artwork for ${project}. Audience: ${audience}. Intended effect: ${outcome}.`,
        `Source and claim boundary: ${evidence}`,
        sourceReference &&
          `Use the attached identity reference only for this role: ${sourceReference.role}`,
        options.anchor &&
          "Use the attached selected finished artwork as the continuity reference. Preserve the opening premise, character or object identity, palette and lettering. Recompose the scene for this format.",
        scene,
        treatment,
        `Identity: ${identity}`,
        "Show the actual object, interface or outcome the audience will find. Anchor the visual hook in one distinctive detail from the source. Keep any supplied product mark faithful to the reference. Never invent a logo, a screenshot, a QR code or a URL.",
        `Composition: ${composition} Keep important edges and all letters clear of a small centre trim. Check the focal action at 300px wide.`,
        lettering.length
          ? "Draw the following exact lettering into the artwork in this reading order. Natural line breaks are fine. Each line appears once. Use no other words."
          : "Deliver a finished standalone composition without lettering.",
        ...lettering.map((line) => JSON.stringify(line)),
        "Deliver the complete art and typography together. Use original staging and props. Keep each detail that helps the action, reaction or punchline.",
      ]
        .filter(Boolean)
        .join("\n\n");
      return {
        id: stableId(`${campaign}-${id}-${format}`, "job.id"),
        format,
        width,
        height,
        hypothesis,
        prompt,
        reference: options.anchor ?? null,
        sourceReference: sourceReference ?? null,
      };
    });
  });
  const handoff = [
    `Open ${destination} and the finished artwork for ${project}. The audience is ${audience}. The job is to ${outcome[0].toLowerCase() + outcome.slice(1)}.`,
    `Ground claims in the opened source. ${evidence}`,
    "Lead the feed caption with the action or detail someone can see in this particular piece. Give them one reason to open the destination. For a direct message, write an invitation someone could answer. Skip recap, hashtags and invented popularity.",
    "Describe the actual exported image for alt text. Name the subject, the action and any words a reader needs, in reading order. Preserve the correct product, artist and work credits. Reopen the post and the link at phone width.",
    "For motion, choose a real source shot and lead with the payoff. Write the first-frame action, the cut or reveal that explains it, and where to watch or try the full piece. Keep sound, captions and rights tied to the actual source. Treat pitches as drafts until you can play them.",
  ].join("\n\n");
  return {
    campaign,
    project,
    audience,
    outcome,
    baseline,
    destination,
    lettering,
    handoff,
    jobs,
  };
}

function prepare(briefs, options) {
  if (briefs.length > 1 && (options.direction || options.anchor)) {
    throw Error("Select format variants for one brief at a time.");
  }
  if (options.fal && !["flare", "sunburst"].includes(options.fal)) {
    throw Error("Use --fal flare or --fal sunburst.");
  }
  if (options.fal && options.anchor) {
    throw Error(
      "Attach the continuity master in ImageGen. The fal batch is text-to-image.",
    );
  }
  const plans = briefs.map((path) => makePlan(readJson(path), options));
  const jobs = plans.flatMap((plan) => plan.jobs);
  if (new Set(jobs.map((job) => job.id)).size !== jobs.length) {
    throw Error("Each job needs a unique campaign, direction and format name.");
  }
  if (options.fal) {
    if (jobs.some((job) => job.sourceReference)) {
      throw Error(
        "Attach the brief's identity reference in ImageGen. The fal batch is text-to-image.",
      );
    }
    for (const job of jobs) {
      job.endpoint = `openai/gpt-image-2.6/${options.fal}/text-to-image`;
      job.note = job.hypothesis;
      job.input = {
        prompt: job.prompt,
        image_size: {
          width: Math.round(job.width / 16) * 16,
          height: Math.round(job.height / 16) * 16,
        },
        quality: options.fal === "flare" ? "medium" : "high",
        reasoning_effort: "medium",
        num_images: 1,
        output_format: "png",
      };
    }
  }
  if (plans.length === 1) return plans[0];
  return { briefs: plans.map(({ jobs, ...brief }) => brief), jobs };
}

function magick(args) {
  return execFileSync("magick", args, { encoding: "utf8" }).trim();
}

function exportPlan(plan, masters, out) {
  if (!Array.isArray(plan.jobs) || plan.jobs.length === 0)
    throw Error("Supply a plan with jobs.");
  const hashes = new Set();
  const sources = plan.jobs.map((job) => {
    stableId(job.id, "job.id");
    if (!Object.hasOwn(formats, job.format))
      throw Error(`Unknown format ${job.format}.`);
    const [width, height] = formats[job.format];
    const path = resolve(masters, `${job.id}.png`);
    const bytes = readFileSync(path);
    if (!bytes.subarray(0, pngSignature.length).equals(pngSignature))
      throw Error(`Use a PNG master for ${job.id}.`);
    const sha256 = digest(bytes);
    if (hashes.has(sha256))
      throw Error(`Give ${job.id} its own finished master.`);
    hashes.add(sha256);
    const dimensions = magick([
      "identify",
      "-regard-warnings",
      "-format",
      "%w %h\\n",
      path,
    ]);
    if (!/^\d+ \d+$/.test(dimensions))
      throw Error(`Use a single still master for ${job.id}.`);
    const [sourceWidth, sourceHeight] = dimensions.split(" ").map(Number);
    const crop =
      1 -
      Math.min(
        (sourceWidth * height) / (sourceHeight * width),
        (sourceHeight * width) / (sourceWidth * height),
      );
    if (crop > 0.075)
      throw Error(
        `Recompose ${job.id}. This export would trim ${(crop * 100).toFixed(1)}% of one axis.`,
      );
    return {
      job,
      path,
      sha256,
      sourceWidth,
      sourceHeight,
      crop,
      width,
      height,
    };
  });
  mkdirSync(out);
  try {
    const results = sources.map(
      ({
        job,
        path,
        sha256,
        sourceWidth,
        sourceHeight,
        crop,
        width,
        height,
      }) => {
        const size = `${width}x${height}`;
        const file = `${job.id}.png`;
        const preview = `${job.id}-300.webp`;
        magick([
          path,
          "-resize",
          size + "^",
          "-gravity",
          "center",
          "-extent",
          size,
          "-strip",
          join(out, file),
        ]);
        magick([
          join(out, file),
          "-resize",
          "300x",
          "-strip",
          "-quality",
          "90",
          join(out, preview),
        ]);
        return {
          ...job,
          width,
          height,
          master: { width: sourceWidth, height: sourceHeight, sha256 },
          trimPercent: Number((crop * 100).toFixed(2)),
          export: {
            file,
            preview,
            sha256: digest(readFileSync(join(out, file))),
          },
        };
      },
    );
    writeFileSync(
      join(out, "review.html"),
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Share export review</title>
<style>body{font:16px system-ui;margin:3vw;background:#110d21;color:white}main{display:flex;gap:2rem;flex-wrap:wrap}a{color:inherit;max-width:100%;overflow-wrap:anywhere}img{display:block;max-width:100%;margin-bottom:.6rem}</style>
<h1>Share export review</h1>
<p>Check the name, mark, crop and lettering at feed size. Open a proof to inspect the full export.</p>
<main>${results.map(({id, width, height, export: file}) =>
        `<a href="${file.file}"><img src="${file.preview}" width="300" alt="${id}">${id}<br>${width} × ${height}</a>`
      ).join("")}</main>`,
    );
    writeFileSync(
      join(out, "source.json"),
      printJson({ ...plan, jobs: results }),
    );
  } catch (error) {
    rmSync(out, { recursive: true });
    throw error;
  }
}

const help = `Prepare Share artwork
  node scripts/prepare-share-art.mjs --brief <brief.json> [--brief <another.json>] [--formats wide,link] [--fal flare|sunburst]
  node scripts/prepare-share-art.mjs --brief <brief.json> --direction <id> --anchor <image reference>
  node scripts/prepare-share-art.mjs --plan <plan.json> --masters <folder> --out <new folder>

Formats: wide, link, square, feed, story, photo, poster, panorama.
Generate one finished composition per job using its prompt. Attach the selected
image as the reference for format variants. Save each master as <job.id>.png.
Pass a --fal plan to generate-app-art.mjs for a text-to-image batch.
ImageMagick exports the finished PNGs and 300px proofs with source hashes.
Compare with the baseline at 300px. Record lettering, first-read action and
payoff before choosing. Use Share or Decisions for publication review.`;

try {
  const { values } = parseArgs({
    options: {
      brief: { type: "string", multiple: true },
      fal: { type: "string" },
      formats: { type: "string" },
      direction: { type: "string" },
      anchor: { type: "string" },
      plan: { type: "string" },
      masters: { type: "string" },
      out: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (values.help) console.log(help);
  else if (values.brief && !values.plan && !values.masters && !values.out) {
    process.stdout.write(printJson(prepare(values.brief, values)));
  } else if (
    values.plan &&
    values.masters &&
    values.out &&
    !values.brief &&
    !values.direction &&
    !values.anchor &&
    !values.formats &&
    !values.fal
  ) {
    exportPlan(readJson(values.plan), values.masters, values.out);
  } else throw Error(help);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
