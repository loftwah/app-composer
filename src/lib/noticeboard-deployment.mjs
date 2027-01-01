import { zip } from "../../lib/launch-kit/archive.mjs";
import { boardHtml } from "./noticeboard.mjs";

const config = {
  name: "<your-worker-name>",
  compatibility_date: "2026-12-04",
  assets: { directory: "./site" },
};

const readme = `# Publish this noticeboard

Open index.html in any browser to preview it offline. This file is the entire
app. Keep it outside the site folder as editable source and as a backup.

1. Open wrangler.jsonc and replace <your-worker-name> with a new Worker name
   you control. If this is an update, use the existing Worker name and confirm
   its account and live URL before deploying.
2. Run \`node prepare.mjs\` to copy index.html into site/. Only that directory
   is served. It contains no account settings or credentials.
3. In the intended Cloudflare account, use your installed Wrangler to run
   \`wrangler dev\` and review the local page. When you're ready to make it
   public, confirm the target in \`wrangler whoami\` and run \`wrangler deploy\`.
4. Open the returned HTTPS address and check the title, items and checkboxes.

For a second change, reopen index.html in the Maestro noticeboard editor, or
edit it directly in your checkout. Replace the source index.html, run prepare
again and preview it before publishing to the same Worker. Keep the old file
in your own source history. Restore an earlier version by using that copy
and repeating the same preview and deploy steps.

This static app makes no network requests of its own and does not save checked
items to a server. Your visitors each use their own checkboxes.
`;

/** @param {import("./noticeboard.mjs").BoardDraft} draft @param {string} css */
export function noticeboardDeployment(draft, css) {
  const files = {
    "index.html": boardHtml(draft, css),
    "wrangler.jsonc": JSON.stringify(config, null, 2) + "\n",
    "prepare.mjs": [
      'import { copyFileSync, lstatSync, mkdirSync, readdirSync } from "node:fs";',
      'const site = new URL("./site/", import.meta.url);',
      'mkdirSync(site, { recursive: true });',
      'if (!lstatSync(new URL("./site", import.meta.url)).isDirectory() ||',
      '  readdirSync(site, { withFileTypes: true }).some((entry) => entry.name !== "index.html" || !entry.isFile())) {',
      '  throw new Error("The site folder must contain only a regular index.html. Use a clean workspace.");',
      '}',
      'copyFileSync(new URL("./index.html", import.meta.url), new URL("index.html", site));',
      "",
    ].join("\n"),
    "readme.md": readme,
  };
  const encoder = new TextEncoder();
  return zip(new Map(Object.entries(files).map(([name, contents]) => [name, encoder.encode(contents)])));
}
