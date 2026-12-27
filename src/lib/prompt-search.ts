import { promptModules } from "./prompt-library.ts";

// Words people use for these jobs that are absent from the short titles.
// Keep draft text, example inputs and the shared boilerplate out of search.
const terms: Record<string, string> = {
  build: "make create new website site web page landing page prototype",
  "build-game": "build create playable mobile games",
  change: "edit improve update existing website feature mobile layout",
  brand: "design redesign branding colours colors logo fonts style theme",
  compose: "guestbook showcase linkarooie integration combine apps",
  verify: "go live deploy website shipping production test release",
  costs: "cheap cheaper bill billing charges reduce cost spending expensive usage money",
  health: "keep healthy checkup maintenance",
  updates: "upgrade outdated packages dependencies",
  maintain: "backup back up restore rollback recover files",
  incident: "outage down offline broken production",
  hook: "webhook callback",
  inbox: "send email contact form messages enquiries notifications",
  workflow: "automation automate tasks trigger",
  "sign-in": "login log in signup register authentication oauth",
  connections: "api key credentials secret",
  stripe: "payment card payments accept money",
  paypal: "payments accept money",
  shopify: "sell online store shop ecommerce products",
  printful: "print on demand merch merchandise",
  "share-kit": "social media screenshots demo video",
  "find-bug": "fix bugs error broken debug crash troubleshoot",
  "fix-checks": "fix broken tests failing ci",
  regressions: "regression stopped working",
  "remove-unused": "dead code cleanup dependencies",
  performance: "speed up faster loading page mobile website",
  "query-performance": "sql slow database query",
  accessibility: "screen reader keyboard contrast a11y",
  review: "pr code review",
};
const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const index = promptModules.map((item) => ({
  id: item.id,
  title: normalize(item.title),
  key: normalize(item.id),
  aliases: terms[item.id] ?? "",
  context: normalize(item.description + " " + item.category),
}));

export function promptMatches(value: string) {
  const query = normalize(value);
  if (!query) return value.trim() ? [] : index.map((job) => job.id);
  const words = query
    .split(" ")
    .filter((word) => !/^(a|an|the|my|i|to|please|want)$/.test(word));
  if (!words.length) words.push(query);
  const matches = [];
  for (const job of index) {
    let score =
      job.title === query || job.key === query
        ? 100
        : job.title.includes(query)
          ? 20
          : 0;
    for (const word of words) {
      if (job.title.includes(word) || job.key.includes(word)) score += 5;
      else if (job.aliases.split(" ").some((alias) => alias.startsWith(word)))
        score += 3;
      else if (job.context.includes(word)) score++;
      else {
        score = -1;
        break;
      }
    }
    if (score >= 0) matches.push({ id: job.id, score });
  }
  // For compound requests, offer one task for each stated maintenance goal.
  // Keep literal titles and exact matches ahead of broad suggestions.
  if (!matches.length && words.length > 1) {
    const goals: [RegExp, string][] = [
      [/\b(health|healthy|checkup|maintenance)\b/, "health"],
      [/\b(lean|unused|prune|cleanup|bloat)\b/, "remove-unused"],
      [/\b(upgrades?|outdated|updates?|watch for changes)\b/, "updates"],
      [/\b(cheap|cheaper|costs?|bill|spending|charges)\b/, "costs"],
      [/\b(slow|faster|speed)\b/, "performance"],
      [/\b(accessibility|contrast|keyboard)\b/, "accessibility"],
      [/\b(regressions?|stopped working)\b/, "regressions"],
    ];
    const jobs = goals.filter(([pattern]) => pattern.test(query)).map(([, id]) => id);
    if (jobs.length > 1) return jobs;
  }
  return matches.sort((a, b) => b.score - a.score).map((match) => match.id);
}
