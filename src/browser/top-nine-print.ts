// Keep the portrait composition inside Story's controls. Top Nine's 4:5
// frame already fits a 936px grid of square tiles and a separate signature.
export function nineFrame(height: number) {
  const top = height === 1920 ? 250 : 0;
  const bottom = height === 1920 ? 320 : 0;
  const footer = height - bottom - 114;
  const grid = height === 1080 ? 254 : top + 282;
  return { top: top + 72, footer, grid };
}

type Context = CanvasRenderingContext2D;

// Match the visual voice to the existing three styles. No downloaded covers,
// type files or marks. Unranked tiles have no implied position numbers.
export function nineMotif(
  ctx: Context,
  skin: number,
  index: number,
  x: number,
  y: number,
  width: number,
  height: number,
  ink: string,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.strokeStyle = ctx.fillStyle = ink;
  if (skin === 1) {
    ctx.translate(width, 0);
    ctx.globalAlpha = 0.22;
    for (let r = 32; r <= 170; r += 8) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.lineWidth = (r / 8 + index) % 5 === 0 ? 5 : 2;
      ctx.stroke();
    }
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin === 2) {
    for (let i = 0; i < 10; i++) {
      const rows = 1 + ((i * 7 + index * 3) % 5);
      for (let j = 0; j < rows; j++) {
        ctx.globalAlpha = j === rows - 1 ? 0.8 : 0.23;
        ctx.fillRect(width - 24 - i * 12, 55 - j * 10, 9, 7);
      }
    }
  } else {
    ctx.globalAlpha = 0.32;
    ctx.fillRect(width - 92, 32, 67, 2);
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(width - 25, 33, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const clusters =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

// Canvas's maxWidth alone compresses a long word into a single thin line.
// Prefer intact words, then break only when even a smaller face needs it.
export function nineText(
  ctx: Context,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  initial: number,
  skin: number,
  align: "middle" | "bottom" = "middle",
) {
  const family =
    skin === 1
      ? "Georgia,serif"
      : skin === 2
        ? "ui-monospace,monospace"
        : "system-ui";
  const words = text.split(/\s+/);
  for (let size = initial; size >= 10; size--) {
    ctx.font = "700 " + size + "px " + family;
    const step = size * 1.14;
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? line + " " + word : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      if (ctx.measureText(word).width > width) {
        if (size > Math.max(32, initial * 0.72)) {
          lines.length = 0;
          line = "";
          break;
        }
        line = "";
        for (const { segment } of clusters?.segment(word) ??
          Array.from(word, (segment) => ({ segment }))) {
          if (line && ctx.measureText(line + segment).width > width) {
            lines.push(line);
            line = "";
          }
          line += segment;
        }
      }
    }
    if (!line) continue;
    lines.push(line);
    const room = height - lines.length * step;
    if (room < 0 && size > 10) continue;
    ctx.save();
    ctx.textBaseline = "middle";
    const first =
      y + Math.max(0, room) / (align === "bottom" ? 1 : 2) + step / 2;
    lines.forEach((value, i) =>
      ctx.fillText(value, x, first + i * step, width),
    );
    ctx.restore();
    return;
  }
}
