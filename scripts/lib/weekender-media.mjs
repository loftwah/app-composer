// MIT. Plan only the two broken references on the four published Weekender stories.
// The caller owns the local session, save, review and publication.
import { matchPublisherEntries } from "../../lib/wordpress/reconcile.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { basename } from "node:path";

export const guidePath = "/downloads/weekender-fictional-guide.txt";
export async function planWeekenderRepair({
  inventory,
  entries,
  media,
  read,
  matches,
}) {
  const origin = inventory.site.origin;
  assert(inventory.fictional && /^http:\/\/localhost:\d+$/.test(origin));
  assert.equal(inventory.media.length, 3);
  const guides = inventory.media.filter((m) => m.mime === "text/plain");
  assert.equal(guides.length, 1);
  const guide = guides[0];
  async function verify(source, path) {
    const url = new URL(source.url);
    assert(
      url.origin === origin &&
        !url.username &&
        !url.password &&
        url.pathname.startsWith("/wp-content/uploads/"),
    );
    const bytes = await read(path);
    assert.equal(bytes.length, source.bytes, "Recovery file size differs");
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      source.sha256,
      "Recovery file hash differs",
    );
  }
  await verify(guide, guidePath);
  const images = new Map();
  for (const source of inventory.media.filter((m) => m.mime === "image/webp")) {
    const matches = media.filter((m) => m.filename === basename(source.url));
    assert.equal(matches.length, 1, "Choose one matching local image");
    const [local] = matches;
    assert(
      local.status === "ready" &&
        local.mimeType === source.mime &&
        local.alt === source.alt &&
        local.caption === source.caption,
      "Check the local file and its credits",
    );
    assert(/^[0-9A-HJKMNP-TV-Z]{26}$/.test(local.id));
    assert(
      /^\/_emdash\/api\/media\/file\/[A-Za-z0-9_-]{1,100}\.webp$/.test(
        local.url,
      ),
    );
    await verify(source, local.url);
    images.set(source.id, { source, local });
  }
  assert.equal(images.size, 2);
  const stories = inventory.articles.filter((a) => a.status === "publish");
  assert.equal(stories.length, 4);
  const { matched, unresolved } = matchPublisherEntries(
    { articles: stories, pages: [] },
    entries.map(({ item, _rev }) => ({
      item,
      id: item.id,
      slug: item.slug,
      collection: "posts",
      revision: _rev,
    })),
    matches,
  );
  assert.equal(
    unresolved.length,
    0,
    "Reconcile the imported story identities and revisions first",
  );
  return [...matched]
    .map(([{ item, revision: _rev }, story]) => {
      assert(
        typeof _rev === "string" &&
          _rev &&
          item.status === "published" &&
          !item.draftRevisionId &&
          item.data.title === story.title,
        "Resolve draft or publication changes first",
      );
      const { source, local } = images.get(story.featuredImage);
      const image = item.data.featured_image;
      const content = structuredClone(item.data.content);
      const links = content
        .flatMap((block) => block.markDefs ?? [])
        .filter(
          (mark) =>
            mark._type === "link" &&
            (mark.href === guide.url || mark.href === guidePath),
        );
      assert.equal(links.length, 1, "Check the guide link");
      const data = {};
      if (
        image.provider === "external" &&
        image.src === source.url &&
        !image.id
      ) {
        data.featured_image = {
          provider: "local",
          id: local.id,
          src: local.url,
        };
      } else
        assert(
          image.provider === "local" &&
            image.id === local.id &&
            (image.src === local.url ||
              (!image.src && image.meta?.storageKey === basename(local.url))),
          "Another image was selected",
        );
      if (links[0].href === guide.url) {
        links[0].href = guidePath;
        data.content = content;
      }
      assert(
        !JSON.stringify({ ...item.data, ...data }).includes(origin + "/"),
        "Check other WordPress references",
      );
      return { id: item.id, _rev, data, publishedAt: item.publishedAt };
    })
    .filter((plan) => Object.keys(plan.data).length);
}
