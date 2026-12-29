// Projects and custom samples stay in IndexedDB. This optional cache contains
// the instrument and all the kit patches, never user content or API replies.
const scope = "/sp16/";
const cacheName = "spin-sp16-assets-v1";
const files = [
  "",
  "boot.js",
  "standalone.css",
  "studio.js",
  "live.js",
  "input.js",
  "skins.js",
  "card.js",
  "share.js",
  "play.js",
  "play.css",
  "jam.js",
  "studio.css",
  "offline.js",
  "midi.js",
  "transfer.js",
  "follower.js",
  "follow.css",
  "follow.html",
  "bridge.js",
  "bridge.css",
  "protocol.js",
  "audio.js",
  "backing.js",
  "clock.js",
  "library.js",
  "panel.js",
  "project.js",
  "samples.js",
  "finishes.webp",
  ...Array.from({ length: 9 }, (_, i) => "skin-" + i + ".webp"),
];

export async function offline(remove = false) {
  if (!("serviceWorker" in navigator) || !("caches" in window))
    throw Error("Offline storage requires HTTPS and browser storage access.");
  const workers = navigator.serviceWorker;
  const url = location.origin + scope;
  if (remove) {
    const registration = await workers.getRegistration(scope);
    if (registration?.scope === url) await registration.unregister();
    await caches.delete(cacheName);
    return "Offline player removed. Your local beats and samples are still here.";
  }
  const packed = typeof SP16_STYLES !== "undefined";
  const integrity = packed
    ? (
        await (
          await fetch(url + "release.json", {
            cache: "no-store",
            credentials: "omit",
          })
        ).json()
      ).integrity
    : null;
  if (packed && !integrity?.["studio.js"])
    throw Error("Reconnect to update the offline player.");
  const cache = await caches.open(cacheName);
  // Cache.addAll commits the whole batch or leaves a previous copy intact.
  await cache.addAll(
    (packed ? Object.keys(integrity) : files).map(
      (file) =>
        new Request(url + file, {
          cache: "reload",
          credentials: "omit",
          integrity: integrity?.[file] || "",
        }),
    ),
  );
  const registration = await workers.register(scope + "sw.js", { scope });
  const worker =
    registration.installing || registration.waiting || registration.active;
  if (!worker) throw Error("The offline player could not start.");
  await new Promise((resolve, reject) => {
    const check = () => {
      if (worker.state === "activated" || worker.state === "redundant") {
        worker.removeEventListener("statechange", check);
        if (worker.state === "activated") resolve();
        else reject(Error("Offline player installation failed."));
      }
    };
    worker.addEventListener("statechange", check);
    check();
  });
  return "Bookmark " + url + " for offline access to your kits and beats.";
}
