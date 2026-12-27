// Optional review only. Fetch each distinct official page once, without an
// account, billing credentials, AI calls or deployment side effects.
// Compare successive results before changing the reviewed rates or date.
import { createHash } from "node:crypto";
import { parts, terms, checked } from "../src/lib/cloudflare-recipe.mjs";
const urls = [
  ...new Set([...Object.values(parts), ...terms].map((item) => item.url)),
].sort();
const entries = [];
for (let i = 0; i < urls.length; i += 3) {
  entries.push(
    ...(await Promise.all(
      urls.slice(i, i + 3).map(async (url) => {
        const markdown = url.startsWith("https://developers.cloudflare.com/");
        const source = markdown ? url + "index.md" : url;
        if (!markdown && url !== "https://www.cloudflare.com/startups/")
          throw Error("Unexpected source");
        const response = await fetch(source, {
          redirect: "error",
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) throw Error(source + " returned " + response.status);
        const body = await response.text();
        const relevant = markdown
          ? body
              .split("\n")
              .filter((line) =>
                /\$|included|billed|percent|retention|spending limit|% fee/i.test(
                  line,
                ),
              )
              .join("\n")
          : body.match(
              /Workers AI:.{1,180}?Not covered by credits.{1,300}?AI Gateway:.{1,180}?Not covered by credits/i,
            )?.[0];
        if (!relevant) throw Error("Check source format at " + url);
        return {
          url,
          sha256: createHash("sha256").update(relevant).digest("hex"),
        };
      }),
    )),
  );
}
console.log(JSON.stringify({ checked, entries }, null, 2));
