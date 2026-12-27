import {
  categories,
  regions,
  opportunityFeedScope,
  opportunityUpdates,
  opportunityDate,
  staleOpportunity,
} from "./opportunities.ts";
import { publicPageCanonical } from "./public-pages.mjs";

export function opportunityRoundup(params: URLSearchParams, now: number) {
  const scope = opportunityFeedScope(params);
  for (const key of ["region", "category"]) {
    if (params.has(key) && (!scope.has(key) || params.getAll(key).length !== 1))
      return null;
  }
  const items = opportunityUpdates(scope, now);
  if (!items.length) return null;
  const query = scope.size ? "?" + scope.toString() : "";
  const url = publicPageCanonical("/opportunities/roundup").href + query;
  const region =
    regions[scope.get("region") as keyof typeof regions] ?? "All regions";
  const category =
    categories[scope.get("category") as keyof typeof categories] ??
    "All categories";
  const title = region + " updates";
  const organiser = category;
  const location =
    items.length === 1
      ? items[0].title
      : items.length + " listings · " + items[0].title + " and more";
  const label = items.some((item) => staleOpportunity(item, now))
    ? "Needs recheck"
    : "What changed";
  const oldest = items.map((item) => item.verifiedOn).sort()[0];
  const checked =
    (items.length > 1 ? "Oldest check " : "Checked ") + opportunityDate(oldest);
  const caption = [
    title,
    category,
    location,
    label + " · " + checked,
    url,
  ].join("\n");
  return {
    items,
    query,
    path: "/opportunities/roundup/card.png" + query,
    card: { title, organiser, location, label, checked, caption, url },
  };
}
