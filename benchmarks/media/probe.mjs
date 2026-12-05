#!/usr/bin/env node
// MIT. Local technical evidence for a benchmark or a private craft review.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { basename, extname } from "node:path";
import { parseArgs } from "node:util";

const inputFormats = {
  video: { extensions: [".mp4", ".mov", ".mkv", ".webm"], demuxers: "mov,matroska,webm" },
  image: { ".png": "png_pipe", ".jpg": "jpeg_pipe", ".jpeg": "jpeg_pipe", ".webp": "webp_pipe" },
};
const thresholds = { blackSeconds: 0.2, freezeSeconds: 0.75, quietSeconds: 0.25, quietDb: -45 };
const durationToleranceSeconds = 0.125;
const usage = `Usage
  node benchmarks/media/probe.mjs --video cut.mp4 --expect-seconds 33 --require-audio
  node benchmarks/media/probe.mjs --image cover.png --image alternate.webp --image-size 1280x720
  Combine --video and --image to report on several files. FFmpeg and FFprobe must be on PATH.`;

function run(program, args) {
  const result = spawnSync(program, args, { maxBuffer: 8 * 1024 * 1024, timeout: 90_000 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const message = result.stderr.toString().trim();
    throw new Error(message || `${program} exited with ${result.status ?? result.signal}`);
  }
  return result;
}

function inputOptions(kind, format) {
  const demuxers = kind === "video" ? inputFormats.video.demuxers : format;
  return ["-protocol_whitelist", "file", "-format_whitelist", demuxers, ...(format ? ["-f", format] : [])];
}

const numberOrNull = (value) => value == null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);

function displayRotation(stream) {
  return numberOrNull(stream.side_data_list?.find((item) => item.rotation != null)?.rotation ?? stream.tags?.rotate);
}

function videoMeasurements(file, picture, sound) {
  const filters = [
    `blackdetect=d=${thresholds.blackSeconds}`,
    `freezedetect=n=-50dB:d=${thresholds.freezeSeconds}`,
  ].join(",");
  const mapping = sound
    ? ["-map", `0:${sound.index}`, "-af", `silencedetect=n=${thresholds.quietDb}dB:d=${thresholds.quietSeconds},volumedetect`]
    : [];
  const { stdout, stderr } = run("ffmpeg", [
    "-hide_banner", "-nostdin", "-nostats", "-xerror", "-progress", "pipe:1", ...inputOptions("video"),
    "-noautorotate", "-i", file, "-map", `0:${picture.index}`, "-vf", filters,
    "-fps_mode", "passthrough", ...mapping, "-f", "null", "-",
  ]);
  const progress = stdout.toString();
  const log = stderr.toString();
  const decodedVideoFrames = Number([...progress.matchAll(/^frame=(\d+)$/gm)].at(-1)?.[1] ?? 0);
  const markers = [...log.matchAll(/\b(black_start|black_end|freeze_start|freeze_end|silence_start|silence_end)\s*:\s*(-?[\d.]+)/g)]
    .map(([, event, seconds]) => ({ event, atSeconds: Number(seconds) }));
  // FFmpeg emits silence boundaries while decoding separate streams. Present them in playback order.
  markers.sort((a, b) => a.atSeconds - b.atSeconds);
  return {
    decodedVideoFrames,
    audio: sound ? {
      codec: sound.codec_name ?? null,
      channels: sound.channels ?? null,
      sampleRate: numberOrNull(sound.sample_rate),
      streamDurationSeconds: numberOrNull(sound.duration),
      meanDbfs: numberOrNull(/mean_volume:\s*(-?[\d.]+) dB/.exec(log)?.[1]),
      peakDbfs: numberOrNull(/max_volume:\s*(-?[\d.]+) dB/.exec(log)?.[1]),
    } : null,
    markers,
  };
}

function imageMeasurements(file, picture, format) {
  const factor = Math.min(1, 512 / Math.max(picture.width, picture.height));
  const width = Math.max(1, Math.round(picture.width * factor));
  const height = Math.max(1, Math.round(picture.height * factor));
  const { stdout: rgba } = run("ffmpeg", [
    "-v", "error", "-nostdin", "-xerror", ...inputOptions("image", format), "-noautorotate", "-i", file,
    "-map", `0:${picture.index}`, "-vf", `scale=${width}:${height}`, "-frames:v", "1",
    "-pix_fmt", "rgba", "-f", "rawvideo", "pipe:1",
  ]);
  const total = width * height;
  if (rgba.length !== total * 4) throw new Error("Decoded image did not return one complete frame.");
  let transparent = 0;
  let translucent = 0;
  let nearBlack = 0;
  let nearWhite = 0;
  for (let offset = 0; offset < rgba.length; offset += 4) {
    const alpha = rgba[offset + 3];
    if (alpha === 0) {
      transparent++;
      continue;
    }
    if (alpha < 255) translucent++;
    const red = rgba[offset], green = rgba[offset + 1], blue = rgba[offset + 2];
    if (Math.max(red, green, blue) <= 8) nearBlack++;
    if (Math.min(red, green, blue) >= 247) nearWhite++;
  }
  const percent = (count, denominator) => denominator ? Number((100 * count / denominator).toFixed(2)) : null;
  return {
    sampledWidth: width,
    sampledHeight: height,
    transparentPercent: percent(transparent, total),
    translucentPercent: percent(translucent, total),
    nearBlackPercentOfVisible: percent(nearBlack, total - transparent),
    nearWhitePercentOfVisible: percent(nearWhite, total - transparent),
  };
}

async function inspect(kind, input, expectations) {
  const name = basename(input);
  const file = await realpath(input);
  const before = await stat(file);
  const extension = extname(name).toLowerCase();
  const allowedExtensions = kind === "video" ? inputFormats.video.extensions : Object.keys(inputFormats.image);
  if (!before.isFile() || !allowedExtensions.includes(extension)) {
    throw new Error(`Use a local ${allowedExtensions.join(", ")} file.`);
  }
  const imageFormat = kind === "image" ? inputFormats.image[extension] : null;
  const profile = JSON.parse(run("ffprobe", [
    "-v", "error", ...inputOptions(kind, imageFormat), "-show_format", "-show_streams", "-of", "json", file,
  ]).stdout);
  const picture = profile.streams.find((stream) => stream.codec_type === "video" && stream.disposition?.attached_pic !== 1);
  if (!picture?.width || !picture?.height) throw new Error("No decodable picture stream was found.");
  const audioStreams = profile.streams.filter((stream) => stream.codec_type === "audio");
  const pictureDurationSeconds = numberOrNull(picture.duration);
  const durationSeconds = numberOrNull(profile.format?.duration) ?? pictureDurationSeconds;
  const video = kind === "video" ? videoMeasurements(file, picture, audioStreams[0]) : null;
  const image = kind === "image" ? imageMeasurements(file, picture, imageFormat) : null;
  const hash = createHash("sha256");
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  const after = await stat(file);
  if (before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs) {
    throw new Error("The file changed while being measured. Run the check again.");
  }
  const checks = { decoded: video ? video.decodedVideoFrames > 0 : true };
  if (video && expectations.seconds != null) {
    const withinTolerance = (duration) => Math.abs(duration - expectations.seconds) <= durationToleranceSeconds;
    checks.durationWithinTolerance = durationSeconds != null && withinTolerance(durationSeconds) &&
      (pictureDurationSeconds == null || withinTolerance(pictureDurationSeconds));
  }
  if (video && expectations.requireAudio) checks.audioPresent = audioStreams.length > 0;
  const expectedImage = expectations.imageSize;
  if (image && expectedImage) {
    checks.imageSizeMatches = picture.width === expectedImage.width && picture.height === expectedImage.height;
  }
  return {
    kind, name, bytes: before.size, sha256: hash.digest("hex"), checks,
    picture: {
      width: picture.width, height: picture.height, rotationDegrees: displayRotation(picture),
      codec: picture.codec_name ?? null, pixelFormat: picture.pix_fmt ?? null,
    },
    ...(video ? {
      video: { durationSeconds, pictureDurationSeconds, frameRate: picture.avg_frame_rate ?? null, audioStreams: audioStreams.length, ...video },
    } : { image }),
  };
}

async function main() {
  const { values } = parseArgs({ options: {
    video: { type: "string", multiple: true }, image: { type: "string", multiple: true },
    "expect-seconds": { type: "string" }, "require-audio": { type: "boolean" }, "image-size": { type: "string" }, help: { type: "boolean" },
  } });
  if (values.help) { console.log(usage); return; }
  const inputs = [
    ...(values.video ?? []).map((input) => ["video", input]),
    ...(values.image ?? []).map((input) => ["image", input]),
  ];
  const seconds = numberOrNull(values["expect-seconds"]);
  const requireAudio = Boolean(values["require-audio"]);
  const size = /^([1-9]\d{0,5})x([1-9]\d{0,5})$/i.exec(values["image-size"] ?? "");
  const imageSize = size ? { width: Number(size[1]), height: Number(size[2]) } : null;
  if (!inputs.length) throw new Error(usage);
  if (values["image-size"] !== undefined && (!imageSize || !values.image?.length)) {
    throw new Error("Image size needs an image input and dimensions in WIDTHxHEIGHT format.");
  }
  if (values["expect-seconds"] !== undefined && !(seconds > 0)) throw new Error("Expected duration must be a positive number.");
  if ((seconds != null || requireAudio) && !values.video?.length) throw new Error("Audio and duration expectations need a video input.");
  const toolVersions = Object.fromEntries(["ffmpeg", "ffprobe"].map((tool) => [tool, run(tool, ["-version"]).stdout.toString().split("\n")[0]]));
  const results = [];
  for (const [kind, input] of inputs) {
    try {
      results.push(await inspect(kind, input, { seconds, requireAudio, imageSize }));
    } catch (error) {
      results.push({ kind, name: basename(input), checks: { decoded: false }, error: error.message });
    }
  }
  const passed = results.every(({ checks }) => Object.values(checks).every(Boolean));
  console.log(JSON.stringify({
    schema: "benchmark-media-probe/v1", passed, toolVersions, thresholds,
    expectations: { durationSeconds: seconds, durationToleranceSeconds, requireAudio, imageSize },
    results,
  }, null, 2));
  if (!passed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 2;
});
