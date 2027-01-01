import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const astro = createRequire(import.meta.resolve("astro"));
const unstorage = createRequire(astro.resolve("unstorage"));
const anymatch = createRequire(unstorage.resolve("anymatch"));

test("Astro and the unstorage watcher use one reviewed matcher", () => {
  assert.equal(astro.resolve("picomatch"), anymatch.resolve("picomatch"));
  const { name, version } = astro("picomatch/package.json");
  assert.equal(name, "@seibarra/wwa-picomatch");
  assert.equal(version, "4.0.8");
  const glob = "src/**/*.{astro,ts}";
  const watch = unstorage("anymatch")([glob, "!src/ignored/**"]);
  assert.equal(watch("src/pages/index.astro"), true);
  assert.equal(watch("src/ignored/admin.ts"), false);
  assert.equal(watch("src/.private/config.ts"), false);
  assert.equal(watch("src/data.json"), false);
  assert.equal(
    astro("picomatch")("src/@(pages|lib)/+(ab).ts")("src/lib/abab.ts"),
    true,
  );
});

test("repeated variable extglobs fall back to literals even with recursion checks disabled", () => {
  for (const pattern of ["+(a*)", "*(ab*)", "+(pages|lib)"]) {
    for (const options of [{}, { maxExtglobRecursion: false }]) {
      const matches = astro("picomatch")(pattern, options);
      assert.equal(matches(pattern), true);
      for (const path of ["a", "ab", "pages", "lib"])
        assert.equal(matches(path), false);
    }
  }
});
