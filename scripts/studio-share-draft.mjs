// Build an offline Share Calendar draft from the preferred Studio pair.
// node scripts/studio-share-draft.mjs pair.zip new.zip WORKSPACE_ID STACK_ID linkedin
// Pick a published stack in the intended workspace. Compare the source ID in
// the destination field with this packet before using the caption or image.
// The existing calendar handler checks stack ownership and publication on
// create. Its stack card stays unchanged. Review thumbnail rights and credit
// separately before attaching it by hand. Never send a packet to a provider.
import { createHash } from "node:crypto";
import { open, writeFile } from "node:fs/promises";
import { MAX_PACKAGE, zip } from "../lib/launch-kit/archive.mjs";
import {
  primaryCaptionProblem,
  shareCalendarCommand,
} from "../src/lib/share-calendar.ts";
import { readStudioPackage } from "../src/lib/studio-package.ts";

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const json = (value) => Buffer.from(JSON.stringify(value, null, 2) + "\n");

export async function studioShareDraft(bytes, workspace, stack, channel) {
  if (!workspace || !stack || !["linkedin", "facebook"].includes(channel))
    throw Error(
      "Choose a workspace, published stack and manual channel (linkedin or facebook).",
    );
  const source = new Uint8Array(bytes);
  const pair = await readStudioPackage(source);
  const sourceSha256 = sha(source);
  const destination = `Studio r${pair.revision} · ${pair.preferredPair.toUpperCase()} · ${sourceSha256}`;
  const command = shareCalendarCommand.parse({
    action: "create",
    studioSourceSha256: sourceSha256,
    workspace,
    stack,
    channel,
    destination,
    caption: pair.title,
    link: "",
    scheduledAt: null,
  });
  const problem = primaryCaptionProblem(channel, command.caption);
  if (problem || command.caption !== pair.title)
    throw Error(
      problem || "Remove spaces around the title in Studio and export again.",
    );
  const commandBytes = json(command);
  const receipt = {
    format: "studio-share-draft/v1",
    state: "draft",
    sourceSha256,
    commandSha256: sha(commandBytes),
    cutSha256: pair.cutSha256,
    revision: pair.revision,
    preferredPair: pair.preferredPair,
    title: pair.title,
    alt: pair.alt,
    thumbnailSha256: sha(new Uint8Array(await pair.png.arrayBuffer())),
    attachment: "Manual only. Check rights, credit and alt text before use.",
  };
  return zip(
    new Map([
      ["calendar-create.json", commandBytes],
      ["receipt.json", json(receipt)],
      ["studio.zip", source],
    ]),
  );
}

async function readBounded(path) {
  const handle = await open(path, "r");
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > MAX_PACKAGE)
      throw Error("Choose a Studio ZIP up to 8 MiB.");
    const bytes = Buffer.alloc(MAX_PACKAGE + 1);
    let size = 0;
    while (size < bytes.length) {
      const { bytesRead } = await handle.read(bytes, size, bytes.length - size);
      if (!bytesRead) break;
      size += bytesRead;
    }
    if (size !== stat.size) throw Error("Source changed while reading.");
    return bytes.subarray(0, size);
  } finally {
    await handle.close();
  }
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 7) throw Error();
    const [, , input, output, workspace, stack, channel] = process.argv;
    const packet = await studioShareDraft(
      await readBounded(input),
      workspace,
      stack,
      channel,
    );
    await writeFile(output, packet, { flag: "wx", mode: 0o600 });
    console.log(
      "Local draft only. No calendar write or upload. SHA-256",
      sha(packet),
    );
  } catch (error) {
    console.error(
      error.code === "EEXIST"
        ? "Choose a new output file. Existing drafts stay untouched."
        : "Check the Studio ZIP, workspace, stack, channel and output path. The finished packet must fit in 8 MiB.\nUsage: node scripts/studio-share-draft.mjs pair.zip new.zip WORKSPACE_ID STACK_ID linkedin|facebook",
    );
    process.exitCode = 1;
  }
}
