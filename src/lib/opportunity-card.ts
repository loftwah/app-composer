import {
  opportunityDate,
  opportunityPath,
  opportunityStatus,
  staleOpportunity,
  statuses,
  type Opportunity,
} from "./opportunities.ts";
import { publicPageCanonical } from "./public-pages.mjs";
import {
  portfolioCardFormats,
  type PortfolioCardFormat,
} from "./portfolio-card-formats.ts";
import { wrapCardText } from "./stack-share-svg.ts";
import type { Measure } from "./insight-card-render.ts";

export function opportunityCard(item: Opportunity, now: number) {
  const status = opportunityStatus(item, now);
  const archived = ["closed", "paused", "past", "withdrawn"].includes(status);
  const label =
    !archived && staleOpportunity(item, now)
      ? "Needs recheck"
      : statuses[status];
  const checked = "Source checked " + opportunityDate(item.verifiedOn);
  const url = publicPageCanonical(opportunityPath(item.id)).href;
  const caption = [
    item.title,
    item.organiser,
    item.location,
    label + " · " + checked,
    url,
  ].join("\n");
  return {
    title: item.title,
    organiser: item.organiser,
    location: item.location,
    label,
    checked,
    url,
    caption,
  };
}

export function opportunityCardSvg(
  card: ReturnType<typeof opportunityCard>,
  format: PortfolioCardFormat,
  measure: Measure,
) {
  const { width: w, height: h } = portfolioCardFormats[format];
  const wide = format === "landscape",
    tall = format === "portrait";
  const left = 64,
    top = tall ? 230 : 75;
  const ink = "#141926",
    paper = "#fff",
    mint = "#a9f9d1";
  const text = (
    line: string,
    y: number,
    size: number,
    fill = paper,
    weight = 500,
    x = left,
  ) =>
    `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}">${line.replace(/[<>&"']/g, (c) => "&#" + c.charCodeAt(0) + ";")}</text>`;
  const size = wide ? 76 : 88,
    lineHeight = size + 4;
  const title = wrapCardText(card.title, size, 700, w - 2 * left, 4, measure);
  const base =
    (wide ? 260 : tall ? 820 : 465) - ((title.length - 1) * lineHeight) / 2;
  const footer = wide ? 492 : tall ? 1410 : 815;
  const address = card.url.replace(/^https:\/\//, "");
  const fit = (s: string, px: number) =>
    Math.min(
      px,
      Math.floor((px * (w - 2 * left)) / Math.max(1, measure(s, px, 500))),
    );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" font-family="Space Grotesk">
  <rect width="${w}" height="${h}" fill="${ink}"/>
  <rect width="${w}" height="16" fill="#fc5b05"/>
  ${text("Maestro   /   AI opportunities", top, wide ? 32 : 40, mint)}
  ${[0, 1, 2].map((i) => `<path d="M${w - 236 + i * 52} ${top}l40 -40m-40 0h40v40" fill="none" stroke="#fc5b05" stroke-width="10"/>`).join("")}
  ${title.map((line, i) => text(line, base + i * lineHeight, size, paper, 700)).join("")}
  ${text(card.organiser, base + (title.length - 1) * lineHeight + (wide ? 58 : 95), fit(card.organiser, wide ? 32 : 45), mint)}
  ${text(card.location, base + (title.length - 1) * lineHeight + (wide ? 102 : 155), fit(card.location, wide ? 30 : 39))}
  <rect y="${footer}" width="${w}" height="${h - footer}" fill="${mint}"/>
  ${text(card.label, footer + (wide ? 54 : 87), wide ? 36 : 58, ink, 700)}
  ${text(card.checked, footer + (wide ? 54 : 146), wide ? 30 : 37, ink, 500, wide ? 650 : left)}
  ${text(address, footer + (wide ? 104 : 212), fit(address, wide ? 30 : 36), ink)}
  </svg>`;
}
