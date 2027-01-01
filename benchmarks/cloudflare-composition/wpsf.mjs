// WPSF-01 reruns the Composer controls, never an external provider trial.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execute = promisify(execFile);
export const id = "wpsf";
export const name = "Field Notes · local checks";
const cases = [
  [
    "c01",
    "Reconnect a second proposal client without duplicating a request",
    "agent-grants",
    "^the scoped MCP endpoint",
    1,
  ],
  [
    "c03",
    "Keep the first draft through five corrections and refuse stale returns",
    "brand-preview-review",
    ".",
    4,
  ],
  [
    "c05",
    "Hold an unverified deployment and preserve the last release receipt",
    "readiness-target",
    "^(target profile|name selection|preparation executes|an acknowledged upload|the first owned release)",
    5,
  ],
];

export async function run() {
  return Promise.all(
    cases.map(async ([id, name, file, match, expected]) => {
      const start = performance.now();
      try {
        const { stdout } = await execute(
          process.execPath,
          [
            "--test",
            "--test-reporter=tap",
            "--test-name-pattern=" + match,
            "tests/" + file + ".test.mjs",
          ],
          {
            cwd: fileURLToPath(new URL("../../", import.meta.url)),
            timeout: 12000,
          },
        );
        const count = (key) =>
          Number(stdout.match(new RegExp("^# " + key + " (\\d+)$", "m"))?.[1]);
        if (
          count("tests") < expected ||
          count("pass") !== count("tests") ||
          ["fail", "skipped", "cancelled", "todo"].some(
            (key) => count(key) !== 0,
          )
        )
          return {
            id,
            name,
            status: "fail",
            detail: "Missing or incomplete cases. Check the named test file.",
          };
        return {
          id,
          name,
          status: "pass",
          detail:
            count("pass") +
            (count("pass") === 1 ? " local check passed in " : " local checks passed in ") +
            Math.round(performance.now() - start) +
            " ms. No provider, live release or parity claim.",
        };
      } catch (error) {
        return {
          id,
          name,
          status:
            error.killed || typeof error.code !== "number" ? "blocked" : "fail",
          detail:
            "Run node --test tests/" +
            file +
            ".test.mjs to inspect the failure locally.",
        };
      }
    }),
  );
}
