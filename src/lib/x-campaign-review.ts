// Planning only. No credentials, transport, publishing queue or permission to spend.
const requestsAllowed = 0;
export function xEstimate(posts: string) {
  if (!/^(0|[1-9]\d{0,3})$/.test(posts)) return null;
  return {
    exampleUSD: ((Number(posts) * 20) / 100).toFixed(2),
    requestsAllowed,
  };
}
export function xAdvice(condition: string) {
  const reasons = new Map([
    ["budget", "The planned cost exceeds the limit."],
    ["credit", "There’s no available credit."],
    ["401", "The other tool couldn’t sign in."],
    ["403", "X refused access."],
    ["429", "The other tool reached its request limit."],
    ["review", "The other app needs approval."],
    ["expired", "The connection has expired."],
  ]);
  const reason = reasons.get(condition);
  return {
    requestsAllowed,
    checkFirst: !reason,
    message: reason
      ? reason +
        " No automatic retry here. Check your profile before posting manually."
      : "A timeout can happen after X accepts a post. Check your profile and any scheduled posts before trying again.",
  };
}

const header =
  "day,utm_source,utm_medium,utm_campaign,utm_content,metric,count";
const dimensions = (link: string) => {
  const tags = new URL(link).searchParams;
  const values = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
  ].map((name) => tags.get(name) ?? "");
  if (
    values[0] !== "x" ||
    values[1] !== "social" ||
    values.some((v) => !/^[a-z0-9_-]+$/.test(v))
  )
    throw Error("Unsupported placement");
  return values.join(",");
};
export function xTemplate(link: string) {
  const tags = dimensions(link);
  return [
    header,
    "YYYY-MM-DD," + tags + ",click,COUNT",
    "YYYY-MM-DD," + tags + ",landing,COUNT",
    "",
  ].join("\n");
}

// The file never leaves the browser. Accept only this campaign's aggregate
// rows. Missing observations are unknown. Each file replaces the last one.
export function xTotals(link: string, csv: string) {
  const tags = dimensions(link);
  const [first, ...rows] = csv
    .replace(/^\uFEFF/, "")
    .trimEnd()
    .split(/\r?\n/);
  if (
    first !== header ||
    rows.length < 1 ||
    rows.length > 732 ||
    csv.length > 131072
  )
    throw Error("Use the template and include up to 732 daily totals.");
  const seen = new Set<string>();
  const days = new Set<string>();
  const counts: Record<"click" | "landing", number | null> = {
    click: null,
    landing: null,
  };
  const today = new Date().toISOString().slice(0, 10);
  for (const [index, row] of rows.entries()) {
    const [day, source, medium, campaign, content, metric, n, ...extra] =
      row.split(",");
    if (
      extra.length ||
      !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) ||
      new Date(day).toISOString().slice(0, 10) !== day ||
      day > today ||
      [source, medium, campaign, content].join(",") !== tags ||
      (metric !== "click" && metric !== "landing") ||
      !/^(0|[1-9]\d{0,8})$/.test(n) ||
      seen.has(day + metric)
    ) {
      throw Error(
        "Check row " +
          (index + 2) +
          ". Use this link’s tags and one whole count per metric per UTC day.",
      );
    }
    seen.add(day + metric);
    days.add(day);
    counts[metric] = (counts[metric] ?? 0) + Number(n);
  }
  const dates = [...days].sort();
  return {
    ...counts,
    from: dates[0],
    through: dates.at(-1),
    days: dates.length,
  };
}
