// One route and cache condition at a time. This worksheet never approves a switch.
export const safeguards = /** @type {const} */ ([
  ["match", "Same content, region and cache condition"],
  ["status", "Expected status and redirect chain, no 429 or server errors"],
  ["search", "Robots, sitemap and canonical links checked"],
  ["privacy", "Drafts, previews and private pages stayed private"],
  ["fresh", "Published changes appeared and withdrawn pages disappeared"],
  ["restore", "Source, uploads, data and DNS fallback tested"],
]);

/** @param {string} text */
export function timings(text) {
  if (!text.trim()) return null;
  const lines = text.replace(/^[\r\n]+|[\r\n]+$/g, "").split(/\r?\n/);
  if (lines.length > 1000) throw Error("Use at most 1,000 readings per side.");
  const pairs = lines.map((line, i) => {
    const parts = /[,\t]/.test(line)
      ? line.split(/[,\t]/).map((field) => field.trim())
      : line.trim().split(/ +/);
    if (
      parts.length !== 2 ||
      !parts.every((n) => /^\d{1,7}(?:\.\d{1,3})?$/.test(n)) ||
      Number(parts[0]) <= 0 ||
      Number(parts[1]) < Number(parts[0])
    )
      throw Error(
        "Check line " +
          (i + 1) +
          ". Enter two positive times in milliseconds. Total time must include the wait for the first byte.",
      );
    return parts.map(Number);
  });
  /** @param {0 | 1} key */
  const stats = (key) => {
    const values = pairs.map((row) => row[key]).sort((a, b) => a - b);
    /** @param {number} q */
    const at = (q) => values[Math.ceil(q * values.length) - 1];
    return { p50: at(0.5), p95: at(0.95), max: at(1) };
  };
  return { count: pairs.length, first: stats(0), total: stats(1) };
}

/** @param {{ source: string, candidate: string, first: string | number, total: string | number, checks: Record<string, string> }} input */
export function compareRoute({ source, candidate, first, total, checks }) {
  /** @type {string[]} */
  const reasons = [];
  /** @param {string} label @param {string} value */
  const read = (label, value) => {
    try {
      return timings(value);
    } catch (e) {
      reasons.push(
        label + " · " + (e instanceof Error ? e.message : String(e)),
      );
      return null;
    }
  };
  const wp = read("WordPress", source),
    em = read("EmDash", candidate);
  if (!wp || !em) reasons.push("Collect readings on both sites.");
  else if (wp.count !== em.count || wp.count < 3)
    reasons.push(
      "Use the same number of readings on each site, at least three per side.",
    );
  const limits = [Number(first), Number(total)];
  if (
    !limits.every((n) => Number.isFinite(n) && n > 0) ||
    limits[1] < limits[0]
  )
    reasons.push(
      "Agree on two time limits first. Total time includes the first byte.",
    );
  else if (em) {
    if (em.first.p95 > limits[0])
      reasons.push("First byte exceeds the agreed limit.");
    if (em.total.p95 > limits[1])
      reasons.push("Total time exceeds the agreed limit.");
  }
  if (wp && em)
    for (const [key, label] of /** @type {const} */ ([
      ["first", "First byte"],
      ["total", "Total time"],
    ])) {
      const slower = [];
      if (em[key].p50 > wp[key].p50) slower.push("median");
      if (em[key].p95 > wp[key].p95) slower.push("p95");
      if (slower.length)
        reasons.push(
          label +
            " is slower at the " +
            slower.join(" and ") +
            ". Recheck the difference under matching conditions.",
        );
    }
  for (const [id, label] of safeguards) {
    if (checks[id] !== "yes")
      reasons.push(
        (checks[id] === "no" ? "Failed" : "Unchecked") + " · " + label,
      );
  }
  return { wp, em, reasons };
}
