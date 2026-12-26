// Owner rehearsal. Only local files, never a publishing or audience event.
import { z } from "zod";
import type { newDecision } from "./portfolio-decision-contract.ts";

export const dockDrop = {
  play: "https://composer-dock-drop.loftwah.workers.dev/",
  source: "https://github.com/loftwah/app-composer-dock-drop",
  remix: "https://maestro.loftwah.com/init/dock-drop",
} as const;

const text = (n: number) => z.string().trim().min(1).max(n);
const cue = z
  .object({
    start: z.number().min(0),
    end: z.number().positive().max(3600),
    text: text(250).regex(/^[^<>\r\n]+$/),
  })
  .strict()
  .refine((row) => row.end > row.start);
const film = z
  .object({
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    cues: z
      .array(cue)
      .min(1)
      .max(300)
      .refine((rows) =>
        rows.every((row, i) => i === 0 || row.start >= rows[i - 1].end),
      ),
  })
  .strict();
const score = z.number().int().nonnegative().max(10_000_000);
export const episode = z
  .object({
    version: z.literal(1),
    game: z.literal("dock-drop"),
    revision: z.string().regex(/^[a-f0-9]{40}$/),
    title: text(100),
    brief: text(360),
    credits: text(300),
    runs: z
      .array(
        z
          .object({
            rule: text(50),
            points: score,
            loads: score,
            perfect: score,
          })
          .strict()
          .refine((row) => row.perfect <= row.loads),
      )
      .min(1)
      .max(5),
    article: text(5000),
    post: text(280),
    episode: film,
    short: film,
  })
  .strict();
export type Episode = z.infer<typeof episode>;
export type Cut = "episode" | "short";

export async function readEpisode(files: File[]) {
  const note = files.find((f) => f.name === "episode.json");
  if (!note || files.length !== 3 || note.size > 160000)
    throw Error("Choose episode.json, episode.mp4 and short.mp4 together.");
  const info = episode.safeParse(JSON.parse(await note.text()));
  if (!info.success)
    throw Error("Check the version, scores and caption times in episode.json.");
  async function match(cut: Cut) {
    const file = files.find((f) => f.name === cut + ".mp4");
    if (
      !file ||
      file.size > 64 * 1024 * 1024 ||
      (await file.slice(4, 8).text()) !== "ftyp"
    )
      throw Error("Choose two MP4 files up to 64 MiB each.");
    const hash = await crypto.subtle.digest(
      "SHA-256",
      await file.arrayBuffer(),
    );
    const hex = Array.from(new Uint8Array(hash), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    if (hex !== info.data?.[cut].sha256)
      throw Error(
        "The " +
          cut +
          " file differs from the recorded cut. Reopen the matching version.",
      );
    return file.slice(0, file.size, "video/mp4");
  }
  return {
    info: info.data,
    episode: await match("episode"),
    short: await match("short"),
  };
}

// This is an unsent Decisions brief. No selected option or vote is recorded.
export function rehearsal(
  item: Episode,
  suggestion: string,
  requestId: string,
): z.input<typeof newDecision> {
  const idea = suggestion.trim().slice(0, 260);
  return {
    requestId,
    project: "Dock Drop",
    question: "Which rule should the next Dock Drop episode test?",
    context:
      item.title +
      " · " +
      item.brief +
      (idea ? "\nUnreviewed suggestion: " + idea : ""),
    maxSelections: 1,
    blindReview: true,
    sources: [
      { label: "Game source", url: dockDrop.source + "/tree/" + item.revision },
      { label: "Route editor", url: dockDrop.remix },
    ],
    options: [
      {
        id: "rush",
        title: "Faster crane",
        pitch: "Switch Motion to Rush.",
        outcome: "Compare the first five drops.",
        pro: "A short test of timing.",
        con: "Less time to line up a load.",
      },
      {
        id: "repair",
        title: "Earlier repair",
        pitch: "Change Repair streak from Three to Two.",
        outcome: "Compare stack width after three loads.",
        pro: "Makes recovery easier to see.",
        con: "Needs a mistake and two perfect landings.",
      },
    ],
  };
}
