import { useState } from "react";
import { Button } from "@cloudflare/kumo";
import type { SocialReviewResult } from "../lib/private-social-review.ts";

const number = new Intl.NumberFormat("en-AU");
const snapshotDate = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeZone: "Australia/Melbourne" });

function stats(result: SocialReviewResult) {
  return [
    ["Followed at export", result.coverage.following],
    ["Didn’t follow back", result.coverage.following - result.coverage.mutual],
    ["Flagged for review", result.groupFlags.count + result.outcomes.remove],
    ["Quiet posting leads", result.activity.quietCandidates],
    ["Profiles looked up", result.profiles],
    ["Kept or protected", result.cohorts.kept],
  ] as const;
}

export function FollowingReviewStats({ result }: { result: SocialReviewResult }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const date = snapshotDate.format(new Date(result.generated));
  const figures = stats(result);

  async function download() {
    setBusy(true);
    setStatus("");
    try {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 1080;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser couldn’t create the stat card.");
      ctx.fillStyle = "#121214";
      ctx.fillRect(0, 0, 1080, 1080);
      ctx.fillStyle = "#fafafa";
      ctx.font = "700 74px system-ui";
      ctx.fillText("X following review", 74, 133);
      ctx.fillStyle = "#c4c4cd";
      ctx.font = "500 28px system-ui";
      ctx.fillText(`Private snapshot · ${date}`, 77, 190);
      for (const [index, [label, value]] of figures.entries()) {
        const x = 76 + (index % 2) * 486;
        const y = 280 + Math.floor(index / 2) * 215;
        ctx.fillStyle = "#52525b";
        ctx.fillRect(x, y - 20, 438, 2);
        ctx.fillStyle = "#ff9258";
        ctx.font = "700 78px system-ui";
        ctx.fillText(number.format(value), x, y + 75);
        ctx.fillStyle = "#fafafa";
        ctx.font = "500 30px system-ui";
        ctx.fillText(label, x, y + 124);
      }
      ctx.fillStyle = "#c4c4cd";
      ctx.font = "500 24px system-ui";
      ctx.fillText("Follow-back is dated. Posting gaps use recent public lookups.", 76, 993);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("The image could not be saved. Try again.");
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = "x-following-review-private.png";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 30_000);
      setStatus("Private stat card downloaded.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The card could not be downloaded.");
    } finally {
      setBusy(false);
    }
  }

  return <details className="fr-review-stats">
    <summary>Review stats &amp; private card</summary>
    <dl>{figures.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{number.format(value)}</dd></div>)}</dl>
    <p className="fr-meta">The card contains these totals and the archive date.</p>
    <Button type="button" variant="secondary" disabled={busy} onClick={() => void download()}>Download private stat card</Button>
    {status && <p role="status">{status}</p>}
  </details>;
}
