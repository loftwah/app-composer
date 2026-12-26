import { execFileSync } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Each row is one frame of the crop reduced to a single 8-bit grey sample.
export function drift(a, b, first) {
  if (!a.length || a.length !== b.length) throw Error("Incomplete frame range");
  const differences = Array.from(a, (v, i) => Math.abs(v - b[i]));
  const peak = Math.max(...differences);
  return {
    first,
    frames: a.length,
    peak,
    worstFrame: first + differences.indexOf(peak),
  };
}

export function measure(path, first, last, x, y, w, h) {
  const file = realpathSync(path);
  if (!statSync(file).isFile()) throw Error("Choose a local file");
  if (
    ![first, last, x, y, w, h].every(
      (v) => Number.isSafeInteger(v) && v >= 0 && v <= 1e6,
    ) ||
    !w ||
    !h ||
    last < first ||
    last - first >= 600
  )
    throw Error("Use whole numbers and a range of 1 to 600 frames");
  const {
    streams: [stream],
  } = JSON.parse(
    execFileSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-f",
        "mov",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height",
        "-of",
        "json",
        file,
      ],
      { timeout: 30000 },
    ),
  );
  if (!stream || x + w > stream.width || y + h > stream.height)
    throw Error("The region must fit inside the encoded picture");
  const args = [
    "-noautorotate",
    "-v",
    "error",
    "-nostdin",
    "-protocol_whitelist",
    "file",
    "-f",
    "mov",
    "-i",
    file,
    "-map",
    "0:v:0",
  ];
  const filter =
    "trim=start_frame=" +
    first +
    ":end_frame=" +
    (last + 1) +
    ",format=gray,crop=" +
    [w, h, x, y].join(":") +
    ",scale=1:1:flags=area";
  const data = execFileSync(
    "ffmpeg",
    [...args, "-vf", filter, "-fps_mode", "passthrough", "-f", "rawvideo", "-"],
    { timeout: 60000, maxBuffer: 65536 },
  );
  if (data.length !== last - first + 1) throw Error("Incomplete frame range");
  return data;
}

if (
  process.argv[1] &&
  pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url
) {
  const [left, right, ...values] = process.argv.slice(2);
  if (values.length !== 7)
    throw Error(
      "Use two local MP4s then first last x y width height tolerance",
    );
  const [first, last, x, y, w, h, tolerance] = values.map(Number);
  if (!Number.isInteger(tolerance) || tolerance < 0 || tolerance > 255)
    throw Error("Set an integer tolerance from 0 to 255");
  const read = (path) => measure(path, first, last, x, y, w, h);
  const report = drift(read(left), read(right), first);
  console.log(JSON.stringify({ ...report, tolerance }));
  if (report.peak > tolerance) process.exitCode = 1;
}
