import trial from "../../../docs/evaluations/clef-public-issues-20261203.json" with { type: "json" };
import build from "../../lib/build.json" with { type: "json" };

export const GET = () => Response.json({
  ...trial,
  source: `https://github.com/loftwah/app-composer/blob/${build.commit}/docs/evaluations/clef-public-issues-20261203.json`,
}, { headers: { "X-Content-Type-Options": "nosniff" } });
