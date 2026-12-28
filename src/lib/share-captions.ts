export type CaptionCue = { start: number; text: string };

// Index the spoken text in WebVTT cue blocks, never IDs, notes or settings.
export function captionCues(source: string): CaptionCue[] {
  const cues: CaptionCue[] = [];
  for (const block of source.replaceAll("\r", "").split(/\n[ \t]*\n/)) {
    const lines = block.trim().split("\n");
    if (/^(NOTE|WEBVTT|STYLE|REGION)(\s|$)/.test(lines[0])) continue;
    const i = lines[0].includes("-->") ? 0 : 1;
    const time = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d\.\d{3})\s+-->\s+(?:\d{2,}:)?[0-5]\d:[0-5]\d\.\d{3}(?:\s|$)/.exec(lines[i] ?? "");
    if (!time) continue;
    const start = Number(time[1] ?? 0) * 3600 + Number(time[2]) * 60 + Number(time[3]);
    const text = lines.slice(i + 1).join(" ").replace(/<[^>]*>/g, "")
      .replaceAll("&amp;", "&").replace(/\s+/g, " ").trim();
    if (Number.isFinite(start) && text) cues.push({ start, text });
  }
  return cues;
}

const normalize = (value: string) => value.toLowerCase().replace(/['’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function captionMatch(cues: CaptionCue[], query: string) {
  const phrase = normalize(query);
  if (phrase.length < 3) return;
  // Include adjoining lines when the speaker's sentence crosses a cue.
  const literal = matchLines(cues, phrase);
  if (literal || !cues.some(cue => cue.text.includes("["))) return literal;
  // A listener may remember the words without the sound descriptions.
  return matchLines(cues, phrase, true);
}

function matchLines(cues: CaptionCue[], phrase: string, speechOnly = false) {
  const indices: number[] = [];
  const lines: string[] = [];
  cues.forEach(({text}, i) => {
    const line = normalize(speechOnly ? text.replace(/\[[^\]]+\]/g, " ") : text);
    if (line) {
      indices.push(i);
      lines.push(line);
    }
  });
  const offset = (" " + lines.join(" ") + " ").indexOf(" " + phrase + " ");
  if (offset < 0) return;
  let from = 0, first = 0;
  for (const [i, line] of lines.entries()) {
    if (from <= offset) first = i;
    from += line.length + 1;
    if (from > offset + phrase.length) {
      return { start: cues[indices[first]].start, text: cues.slice(indices[first], indices[i] + 1).map(cue => cue.text).join(" ") };
    }
  }
}
