/**
 * Read-only, zero-subscription SEO pilot for the owner's two canonical Composer sites.
 * No credentials, third-party domains, publishing, or recursive crawling.
 */
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { auditSite } from "../src/lib/seo-pilot.mjs";
export {
  auditComposerSEO,
  auditSite,
  PILOT_ORIGIN,
} from "../src/lib/seo-pilot.mjs";

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const args = process.argv.slice(2);
  if (args[0] === "--compare") {
    if (args.length !== 3)
      throw Error(
        "Usage: node scripts/seo-pilot.mjs --compare earlier.json later.json",
      );
    const { compareChecks, readAudit } =
      await import("../src/lib/seo-workbench.mjs");
    try {
      const files = args.slice(1).map((path) => {
        const stat = statSync(path);
        if (!stat.isFile() || stat.size > 2097152) throw Error();
        const data = JSON.parse(readFileSync(path, "utf8"));
        return readAudit(data, data.origin);
      });
      const [before, after] = files;
      console.log(
        JSON.stringify(
          {
            profile: after.profile,
            origin: after.origin,
            from: before.checkedAt,
            to: after.checkedAt,
            ...compareChecks(before, after),
          },
          null,
          2,
        ),
      );
    } catch {
      console.error(
        "Choose two complete reports from the same public site, earlier file first. Limit each file to 2 MiB.",
      );
      process.exitCode = 1;
    }
  } else {
    if (args.some((arg) => !["--json", "--maestro"].includes(arg)))
      throw Error("Usage: node scripts/seo-pilot.mjs [--json] [--maestro]");
    const report = await auditSite({ maestro: args.includes("--maestro") });
    if (args.includes("--json")) console.log(JSON.stringify(report, null, 2));
    else {
      console.log(
        `App Composer SEO pilot: ${report.checkedPages}/${report.advertisedPages} URLs (${report.complete ? "complete" : "partial"})`,
      );
      console.log(
        `Checked ${report.checkedAt}; ${report.findings.length} findings`,
      );
      for (const item of report.findings)
        console.log(
          `[${item.severity}] ${item.code} ${item.url} — ${item.advice}`,
        );
    }
    if (!report.complete || report.findings.some((x) => x.severity === "error"))
      process.exitCode = 1;
  }
}
