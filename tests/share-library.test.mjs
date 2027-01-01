import test from "node:test";
import assert from "node:assert/strict";
import { nativeShareArtwork } from "../src/lib/share-catalogue-asset.ts";
import {
  combinedMedia,
  mediaPage,
  publishedMedia,
  webFile,
} from "../src/lib/share-library.ts";
const art = nativeShareArtwork();
const media = publishedMedia(
  [...art, { ...art[0], hiddenFromGallery: true, title: "Excluded piece" }],
  [{ assetId: art[0].assetId, tags: ["special-curation"] }],
);
const find = (query) => mediaPage(media, new URLSearchParams(query));
test("published library excludes hidden records and searches supplied tags", () => {
  assert.equal(find("q=excluded+piece").total, 0);
  assert.equal(find("q=special+curation").total, 1);
  assert.ok(find("project=spin&kind=social").total > 1);
  assert.equal(find("project=spin&kind=video&q=pizza").total, 1);
  assert.equal(find("project=loftwah-pro-bodyboarding&kind=video").total, 16);
  assert.equal(find("kind=audio&q=trombone").total, 1);
});
test("paging reaches the end, and files map to their project", () => {
  const last = find("page=100000");
  assert.equal((last.page - 1) * 36 + last.items.length, media.length);
  assert.equal(webFile("/campaign/spin/wheel-demo.mp4").project, "spin");
  assert.equal(
    webFile("/media-studio/watch/bodyboarding-test.mp4").project,
    "loftwah-pro-bodyboarding",
  );
});

test("combined view prefers the published record and retains prior exports", () => {
  const clip = find("project=spin&kind=video").items[0];
  const earlier = webFile("/campaign/spin/wheel-demo-20261127d.mp4");
  assert.deepEqual(combinedMedia([clip], [webFile(clip.file), earlier]), [
    clip,
    earlier,
  ]);
  assert.equal(
    earlier.thumb,
    "/campaign/spin/wheel-demo-poster-20261127d.webp",
  );
});

test("film posters open as images without repeating the film or leaking raw files", () => {
  const query = "q=developer+advocate&kind=image";
  const { items, counts } = find(query);
  assert.equal(items.length, 1);
  assert.equal(counts.image, 1);
  assert.equal(counts.video, 4);
  assert.equal(counts.all, 4);
  assert.equal(items[0].file, "/articles/developer-advocate-2027/cover.jpg");
  assert.equal(items[0].kind, "image");
  assert.equal(items[0].captions, undefined);
  assert.equal(find("q=developer-advocate-2027+cover.jpg&kind=image").total, 1);
  const cuts = find("project=loftwah-pro-bodyboarding&kind=video").items;
  assert.equal(mediaPage(cuts, new URLSearchParams("kind=image")).total, 1);
  const raw = webFile("/campaign/spin/wheel-demo-20261127d.mp4");
  assert.equal(mediaPage([raw], new URLSearchParams("kind=image")).total, 0);
});

test("poster identity follows the file even when a different original shares its thumbnail", () => {
  const cuts = find("kind=video&q=tool+call+race").items;
  assert.equal(cuts.length, 2);
  const [wide, tall] = cuts.map(m => ({...m, href:"/same"}));
  const posters = rows => mediaPage(rows, new URLSearchParams("kind=image")).items;
  assert.deepEqual(posters([wide,tall]).map(m=>m.file), [wide.thumb,tall.thumb]);
  assert.equal(posters([wide,{...tall,thumb:wide.thumb}]).length,1);
  const alias = {...wide,kind:"image",file:"/another.jpg"};
  assert.equal(posters([alias,wide]).length,2);
  assert.equal(posters([{...alias,file:wide.thumb},wide]).length,1);
});

test("frame, duration and source filters use properties of the selected file", () => {
  assert.equal(find("kind=video&frame=portrait&duration=short&project=spin&has=captions").total,1);
  assert.equal(find("kind=video&frame=portrait&duration=minute&q=tool+call+race").total,1);
  assert.equal(find("kind=image&frame=portrait&project=loftwah-pro-bodyboarding").total,0);
  assert.equal(find("kind=image&has=captions").total,0);
  assert.equal(find("kind=audio&has=cc0").total,4);
  assert.equal(find("kind=audio&has=recipe").total,4);
  assert.equal(find("kind=image&has=cc0").total,0);
  assert.ok(find("has=kit").total>0);
});

test("Black Glass opens the captioned film on Refined under LoftwahFM", () => {
  const result = find("project=loftwahfm&kind=video&q=black+glass");
  assert.equal(result.total, 2);
  assert.ok(result.items.some(m=>m.title==="Refined · Black Glass · 15s"));
  assert.equal(result.items[0].title, "LoftwahFM - Black Glass");
  assert.equal(result.items[0].href, "https://fm.loftwah.com/album/refined/?video=black-glass-b45df1af.mp4");
});

test("Get Weird has one Loftwah film with captions and the album player", () => {
  const result = find("project=loftwah&kind=video&q=get+weird");
  assert.equal(result.total, 1);
  assert.equal(result.items[0].title, "Loftwah - Get Weird");
  assert.equal(result.items[0].href, "https://fm.loftwah.com/album/the-good-stuff/?video=get-weird-20fdf285.mp4");
  assert.equal(result.items[0].captions, "/share/downloads/Get-Weird.vtt");
});

test("every tracked public video and watch release has a catalogue entry or an identified copy", async () => {
  const { execFileSync } = await import("node:child_process");
  const { watchMediaPaths } = await import("../src/lib/watch-files.ts");
  const { default: archive } = await import("../src/data/video-archive.json", { with: { type: "json" } });
  const tracked = execFileSync("git", ["ls-files", "public"], { encoding:"utf8" })
    .split("\n").map(p=>p.slice("public".length));
  const videos = media.filter(m=>m.kind==="video");
  const files = new Set(videos.map(m=>m.file));
  assert.ok(!files.has(undefined));
  assert.equal(files.size,videos.length);
  for(const path of [...tracked,...watchMediaPaths].filter(p=>/\.(mp4|webm|mov|m4v)$/i.test(p))){
    assert.ok(files.has(archive.aliases[path] ?? path),path);
  }
});

test("a video selection spans broadcasts, Studio publications and standalone exports", async () => {
  const { choiceId, picksPath, resolvePicks } = await import("../src/lib/media-selection.ts");
  const videos = publishedMedia([], []).filter(m=>m.kind==="video");
  const titles = ["Loftwah - Get Weird","Pippa · Second cut","Tekz N Effect"];
  const items = titles.map(title=>videos.find(m=>m.title===title));
  const digests = new Map();
  const ids = await Promise.all(items.map(async item=>({id:await choiceId(item,digests)})));
  const key = picksPath(ids).split("/").pop();
  const picks = await resolvePicks(key,media,digests);
  assert.deepEqual(picks.map(m=>m.title),titles);
  assert.ok(picks.every(m=>m.file && !m.file.includes("/studio?")));
});
