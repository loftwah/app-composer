import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { initWasm } from "@resvg/resvg-wasm";
import { opportunities } from "../src/lib/opportunities.ts";
import {
  opportunityCard,
  opportunityCardSvg,
} from "../src/lib/opportunity-card.ts";
import { portfolioCardFormats } from "../src/lib/portfolio-card-formats.ts";
import {
  insightTextMeasure,
  renderInsightCard,
} from "../src/lib/insight-card-render.ts";
await initWasm(readFileSync("node_modules/@resvg/resvg-wasm/index_bg.wasm"));
const font = readFileSync("src/assets/fonts/SpaceGrotesk.ttf.bin");
const measure = insightTextMeasure(font);
const now = Date.parse("2026-12-27T00:00:00Z");
test("only public listing facts appear and stale or expired calls close", () => {
  const item = {
    ...opportunities()[0],
    status: "open",
    lastDay: null,
    endsAt: null,
    closesAt: null,
    verifiedOn: "2026-12-20",
    privateDraft: "hidden",
  };
  const card = opportunityCard(item, now);
  assert.equal(card.label, "Open");
  assert.doesNotMatch(JSON.stringify(card), /hidden/);
  assert.equal(
    opportunityCard({ ...item, verifiedOn: "2025-01-01" }, now).label,
    "Needs recheck",
  );
  assert.equal(
    opportunityCard({ ...item, lastDay: "2026-12-10" }, now).label,
    "Closed",
  );
  assert.equal(
    opportunityCard({ ...item, endsAt: "2026-12-10T00:00:00Z" }, now).label,
    "Past event",
  );
  assert.match(card.caption, new RegExp(card.url));
});
test("render three real PNGs and fit every published title", () => {
  for (const [format, { width, height }] of Object.entries(
    portfolioCardFormats,
  )) {
    for (const item of opportunities()) {
      const card = opportunityCard(item, now);
      const svg = opportunityCardSvg(card, format, measure);
      assert(!svg.includes("…"), item.title);
      assert(svg.includes(card.url.slice(8)));
      if (item === opportunities()[0]) {
        const bytes = Buffer.from(renderInsightCard(svg, font));
        assert.equal(bytes.readUInt32BE(16), width);
        assert.equal(bytes.readUInt32BE(20), height);
        if (process.env.CARD_PREVIEW_DIR)
          writeFileSync(
            process.env.CARD_PREVIEW_DIR + "/opportunity-" + format + ".png",
            bytes,
          );
      }
    }
  }
});
