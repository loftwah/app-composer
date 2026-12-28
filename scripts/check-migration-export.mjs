// Local handoff consumer. No upload, route probes, deployment or agent input.
import { readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import {
  analyse,
  assessEvidence,
  maxBytes,
} from "../public/migration-map/plan.js";
const hash = (text) => createHash("sha256").update(text).digest("hex");
export function verifyExport(planText, reportText, csv) {
  const plan = JSON.parse(planText);
  const report = JSON.parse(reportText);
  const review = analyse(plan);
  if (
    report.format !== "maestro.bulk-review/1" ||
    report.planSHA256 !== hash(planText) ||
    !isDeepStrictEqual(plan, report.plan) ||
    !isDeepStrictEqual(review, report.review) ||
    review.blocked
  )
    throw Error(
      "The report does not match this plan or some entries still need work.",
    );
  const expected = review.rows.filter((r) => r.disposition === "move");
  if (
    !isDeepStrictEqual(
      report.execution?.onlyMoveIds,
      expected.map((r) => r.id),
    ) ||
    report.execution?.format !== "cloudflare-bulk-exact/1"
  )
    throw Error("The export scope differs from the planned moves.");
  // Independent reader for the narrow seven-column profile. The writer quotes both
  // URLs and emits CRLF. Valid addresses cannot contain a literal double quote.
  if (expected.length) {
    if (!csv || hash(csv) !== report.csvSHA256)
      throw Error("Check that the Bulk CSV came from the same plan.");
    const lines = csv.split("\r\n");
    if (lines.pop() !== "" || lines.length !== expected.length)
      throw Error("Check the Bulk row count and line endings.");
    lines.forEach((line, i) => {
      const match =
        /^"([^"]+)","([^"]+)",(301|308|302|307),FALSE,FALSE,FALSE,FALSE$/.exec(
          line,
        );
      const row = expected[i];
      if (
        !match ||
        match[1] !== row.source ||
        match[2] !== row.target ||
        match[3] !== row.response
      )
        throw Error(
          "Check the source, target, status and query policy in the Bulk file.",
        );
    });
  } else if (csv !== undefined || report.csvSHA256 !== null)
    throw Error("There are no moves in this plan.");
  let suppliedChecks = null;
  if (report.suppliedChecks) {
    const { account, environment, release, checkedAt, results } =
      report.suppliedChecks;
    const routes = results.map(
      ({ id, source, hops, content, canonical, locale }) => ({
        id,
        source,
        hops,
        content,
        canonical,
        locale,
      }),
    );
    const checks = assessEvidence(plan, report.planSHA256, {
      format: "maestro.route-observations/1",
      account,
      environment,
      release,
      checkedAt,
      routes,
    });
    if (!isDeepStrictEqual(checks, report.suppliedChecks))
      throw Error(
        "The supplied observations disagree with the reported findings.",
      );
    suppliedChecks = {
      failed: checks.results.filter((r) => r.errors.length).length,
      untested: checks.missing.length,
    };
  }
  return {
    planSHA256: report.planSHA256,
    entries: review.rows.length,
    moves: expected.length,
    excluded: review.counts.exclude,
    suppliedChecks,
    state:
      "Local file comparison only. Ownership, activation and live routes remain unverified.",
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const args = process.argv.slice(2);
  try {
    if (args.length !== 2 && args.length !== 3) throw Error();
    const files = args.map((path, i) => {
      const stat = statSync(path);
      if (!stat.isFile() || stat.size > (i === 0 ? maxBytes : 16 * maxBytes))
        throw Error();
      return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        readFileSync(path),
      );
    });
    console.log(JSON.stringify(verifyExport(...files), null, 2));
  } catch {
    console.error(
      "Check the saved plan, matching private report and Bulk CSV. Omit the CSV only if the plan contains no moves.",
    );
    process.exitCode = 1;
  }
}
