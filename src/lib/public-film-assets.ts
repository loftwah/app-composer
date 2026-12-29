import { workshop } from "./creator-hub-films.ts";
// Only the explicitly listed, reviewed public recordings use this transport. Access checks
// run in the Worker before this helper; ordinary static/admin routing is intact.
import { demoFilms, reviewedDemoFilms } from "./platform-demo.ts";
import mapCampaign from "../../public/campaign/who-keeps-the-map/production-notes.json" with { type: "json" };
import editSplice from "../data/broadcast-kit-edit-splice.json" with { type: "json" };
import paperEdit from "../../public/campaign/who-keeps-the-map/keep-a-copy-paper-v1.json" with { type: "json" };

const origin = "https://composer.loftwah.com";
const films = new Map<string, { href: string; bytes: number; sha256: string }>(
  reviewedDemoFilms(demoFilms).flatMap((film) =>
    film.status === "ready" ? [[film.video.href, film.video] as const] : [],
  ),
);
for (const cut of workshop.cuts) {
  const href = cut.path + ".mp4";
  films.set(href, { href, bytes: cut.bytes, sha256: cut.sha256 });
}
// The public Pippa demo is a committed, reviewed asset; changing its bytes
// requires updating its size and digest so cached ranges cannot mix versions.
films.set("/media-studio/demos/pippa-clip-workflow-20261115.mp4", {
  href: "/media-studio/demos/pippa-clip-workflow-20261115.mp4",
  bytes: 597299,
  sha256: "12f4e3331a61d404ddfeaace4f525d3446926daee549836d50b01289a325f390",
});
films.set("/media-studio/demos/fighter-after-hours-20261115.mp4", {
  href: "/media-studio/demos/fighter-after-hours-20261115.mp4",
  bytes: 6102511,
  sha256: "4776ea2edf943be87137ae29f75e21a75054d6a02c52b734fc509d838bd895b0",
});
films.set("/media-studio/demos/after-hours-audio-trim-20261115.mp4", {
  href: "/media-studio/demos/after-hours-audio-trim-20261115.mp4",
  bytes: 338098,
  sha256: "c4525913ba691dd807479880179431f57eb03e637236f709b6dd4c701baeb987",
});
films.set("/media-studio/demos/after-hours-audio-trim-phone-20261115.mp4", {
  href: "/media-studio/demos/after-hours-audio-trim-phone-20261115.mp4",
  bytes: 233026,
  sha256: "3c8459e4be21f88ed8e63d094d2a38a83124380178d1d28e121176b2232bb1c5",
});
films.set("/brand/campaign/keep-it-yours-20261117.mp4", {
  href: "/brand/campaign/keep-it-yours-20261117.mp4",
  bytes: 5396662,
  sha256: "563f867d204ed809a4b749052f895eac85f267be8d81841dc94d2935d0c32bc1",
});
films.set("/brand/campaign/take-it-with-you-20261118.mp4", {
  href: "/brand/campaign/take-it-with-you-20261118.mp4",
  bytes: 4689521,
  sha256: "187134b76dc0687d95e263d7b3bb2b7cf6507affb4204e61c2badaeff567d046",
});
const mapFilmRoot = "/campaign/who-keeps-the-map/";
for (const { file, bytes, sha256 } of [
  { file: "keep-a-copy.mp4", ...mapCampaign.outputs["keep-a-copy.mp4"] },
  paperEdit.output,
  {
    file: "feedback-to-paper-v1.mp4",
    bytes: 5752167,
    sha256: "8155192f20bbdac77b53ea33a1d663332805805dd979e04bf50221f83941f2e6",
  },
]) {
  const href = mapFilmRoot + file;
  films.set(href, { href, bytes, sha256 });
}
// Reviewed library and article recordings share the reviewed static range transport.
for (const [href, bytes, sha256] of [
  ["/campaign/spin/wheel-demo-20261127e.mp4", 888945, "3c4283bab2d97fef7972f367c74cf21ba76daf7fb16fd0e4f78b6bd5c7844b9f"],
  ["/mycelium/feature.mp4", 8744892, "f309733ac766273545502fd2122c6808f1d3889bc052717c1143b7835b6ea32e"],
  ["/mycelium/spin-draw.mp4", 463851, "2e283a991e992ce8eee6976320b4125fdd5d756cfc67fe950692296c988ac2a6"],
  ["/mycelium/top-nine.mp4", 649516, "d9d7716c03a6e5a0b635594ab4399c4018232c1c815f09fa1c23ecac619c0c1d"],
  ["/drum-machines/one-beat.mp4", 9906971, "d1d67f4bdc1add6ca66bce0bdb5ec26433aeef68d9da30f0005431671692265c"],
  ["/drum-machines/sp16.mp4", 2262486, "a5dc6bb39aacbe22bff87d6ab25796acf01954b496024932e7738751afdee0d6"],
  ["/drum-machines/mp16.mp4", 1956096, "6908214ca94ea4d7279af3f4acc1812e12bf3f7f063eb85ba543aeb67a4c4e37"],
  ["/creation/broadcast-kit/01-womp-womp.wav", 136672, "7011fc1c1e4aa807f4332a0ce3de9c8cc48fbe63351c2d16d636f32c5c764b61"],
  ["/creation/broadcast-kit/02-radio-squelch.wav", 34062, "a73d0476ab24d7054088554c2181322d6730e4109e7be405182efda32ffddc3f"],
  ["/creation/broadcast-kit/03-relay-click.wav", 58986, "b1d20843f1abfdc27c43f812413df62ebc40191ee8e1db1ec3da043827e8b5c1"],
  ["/creation/broadcast-kit/06-scratch-stop.wav", 86934, "638e415e29cfec76e19a50905f9f25e42867f10fd59e65b6c53f89a8f3739bbb"],
  ["/articles/raz/reading-us-20261215.mp3", 8005977, "17aab8f317a14e9902eca5eedf29bb70cfdac74af2ca1c219dfb64437faf32f5"],
  ["/articles/agent-search-discovery-replay-20261127.mp4", 197245, "a44f2532fe22eaa739df0313e8418575bb769779c2a64848f78f798f923b0d32"],
  ["/articles/agent-search-live-20261127.mp4", 115946, "2cd0c10107ab861645577717aeff8659332aa0ceff8f4e888fc89dabb170f379"],
  ["/articles/paperwork-rehearsal-20261127.mp4", 447166, "18fc84d95b61fb8d9c0fde629f7155ac86cef19b3998eda27fbde5584d644f93"],
  ["/articles/prints-creator-workflow-050.mp4", 1235905, "ab5354f377b71960affd0bb10c3a4105d64a4c08e667c6466d5fd968362ad4cb"],
  ["/benchmarks/animate-01/count-me-in.mp4", 1110344, "1767d0b1659e83431fc5ac3a34e33e98947205c87a50bfb92645b376428245b8"],
  ["/benchmarks/animate-01/dispatch.mp4", 755455, "666574a5eb6cf99f927824f2e09e3b58a919cdc6fa6f06e4698307a1f88d2255"],
  ["/benchmarks/animate-01/portrait.mp4", 1192513, "15c14c68a17f734917cabd1022aca33b5e3aa16fab8423f4540ccd96c65e6ea4"],
  ["/benchmarks/animate-01/remotion.mp4", 1070084, "7c569646977adf30266a2b2f8b92e71d23cc8a8f1b7f5d9f8fda6ee0fd20743d"],
  ["/benchmarks/animate-01/signal.mp4", 1174094, "b5dd01ad284f156e1c65f7763bd2b981e6dbfdc0260ef4003bd5bcd66428884a"],
] as const) {
  films.set(href, { href, bytes, sha256 });
}
films.set(editSplice.preview.path, {
  href: editSplice.preview.path,
  bytes: editSplice.preview.bytes,
  sha256: editSplice.preview.sha256,
});
interface Assets {
  fetch(request: Request): Promise<Response>;
}
interface FilmCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<unknown>;
}
interface FilmCaches {
  open(name: string): Promise<FilmCache>;
}
interface FilmExecution {
  waitUntil(task: Promise<unknown>): void;
}
const representationHeaders = (source: Response, bytes: number, contentType: string) => {
  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Length": String(bytes),
    "Cache-Control": "public, max-age=31536000, immutable",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of ["etag", "last-modified"]) {
    const value = source.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  return headers;
};
// ASSETS may omit Content-Length internally. Native FixedLengthStream enforces
// the authored size and supplies a known-length body without buffering it.
const fixedBody = (source: Response, bytes: number, signal: AbortSignal) => {
  const NativeFixedLengthStream = (
    globalThis as unknown as {
      FixedLengthStream: new (length: number) => {
        readable: ReadableStream<Uint8Array>;
        writable: WritableStream<Uint8Array>;
      };
    }
  ).FixedLengthStream;
  const stream = new NativeFixedLengthStream(bytes);
  const controller = new AbortController();
  const abort = () => {
    controller.abort(signal.reason);
    // Also release backpressure if a consumer rejected before reading. A
    // locked reader is cancelled by its consuming API or the request lifetime.
    void stream.readable.cancel().catch(() => {});
  };
  if (signal.aborted) abort();
  else signal.addEventListener("abort", abort, { once: true });
  const done = source
    .body!.pipeTo(stream.writable, { signal: controller.signal })
    .catch(async (error: unknown) => {
      await source.body!.cancel().catch(() => {});
      throw error;
    })
    .finally(() => signal.removeEventListener("abort", abort));
  // A caller always owns done below; also cover synchronous consumer failures.
  void done.catch(() => {});
  return { body: stream.readable, done, abort };
};
const publicHeaders = [
  "range",
  "if-range",
  "if-none-match",
  "if-modified-since",
  "if-match",
  "if-unmodified-since",
];
const failure = () =>
  new Response("Film transport temporarily unavailable.", {
    status: 503,
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
const cancel = async (response: Response) => {
  await response.body?.cancel().catch(() => {});
};
const ifRangeMatches = (value: string | null, response: Response) => {
  if (value === null) return true;
  if (value.startsWith('"')) return value === response.headers.get("etag");
  const modified = response.headers.get("last-modified");
  // A weak/missing validator never authorizes combining partial representations.
  return (
    modified !== null &&
    value === modified &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toUTCString() === value
  );
};
const validPartial = (response: Response, bytes: number, contentType: string) => {
  const interval = response.headers
    .get("content-range")
    ?.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  return (
    interval !== undefined &&
    interval !== null &&
    Number(interval[3]) === bytes &&
    Number(interval[1]) <= Number(interval[2]) &&
    Number(interval[2]) < bytes &&
    response.headers.get("content-length") ===
      String(Number(interval[2]) - Number(interval[1]) + 1) &&
    response.headers.get("content-type")?.split(";", 1)[0].trim() ===
      contentType &&
    !response.headers.has("content-encoding")
  );
};

export async function publicFilmAsset(
  request: Request,
  assets: Assets | undefined,
  storage: FilmCaches = globalThis.caches,
  execution?: FilmExecution,
): Promise<Response | null> {
  const film = films.get(new URL(request.url).pathname);
  if (!film) return null;
  const contentType = film.href.endsWith(".wav") ? "audio/wav" : film.href.endsWith(".mp3") ? "audio/mpeg" : "video/mp4";
  if (!["GET", "HEAD"].includes(request.method))
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
  if (!assets || film.bytes > 10 * 1024 * 1024) return failure();
  const headers = new Headers({ "Accept-Encoding": "identity" });
  for (const name of publicHeaders) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  if (request.method === "HEAD") {
    headers.delete("range");
    headers.delete("if-range");
  }
  const range = headers.get("range");
  // Multiple/unknown/malformed ranges retain the native Assets response. There
  // is no application multipart parser and no arbitrary asset or origin fetch.
  let partial =
    range !== null &&
    range.length <= 128 &&
    /^bytes=(?:\d+-\d*|-\d+)$/.test(range);
  let source: Response | undefined;
  try {
    source = await assets.fetch(
      new Request(origin + film.href, {
        method: request.method,
        headers,
        redirect: "manual",
        signal: request.signal,
      }),
    );
    if (
      source.status === 206 &&
      !ifRangeMatches(headers.get("if-range"), source)
    ) {
      await cancel(source);
      headers.delete("range");
      headers.delete("if-range");
      partial = false;
      source = await assets.fetch(
        new Request(origin + film.href, {
          method: request.method,
          headers,
          redirect: "manual",
          signal: request.signal,
        }),
      );
    }
    if (source.headers.has("set-cookie")) {
      await cancel(source);
      return failure();
    }
    if (
      source.status === 206 &&
      (!partial ||
        request.method !== "GET" ||
        !validPartial(source, film.bytes, contentType))
    ) {
      await cancel(source);
      return failure();
    }
    if (source.status !== 200) return source;
    if (
      source.headers.get("content-type")?.split(";", 1)[0].trim() !==
        contentType ||
      (source.headers.has("content-length") &&
        source.headers.get("content-length") !== String(film.bytes)) ||
      ![null, "identity"].includes(source.headers.get("content-encoding"))
    ) {
      await cancel(source);
      return failure();
    }
    const stored = representationHeaders(source, film.bytes, contentType);
    if (request.method === "HEAD") {
      await cancel(source);
      return new Response(null, { headers: stored });
    }
    if (!source.body) return failure();
    // Native Assets evaluated preconditions above. Full reads still need exact
    // length enforcement, and the Worker context owns their streaming lifetime.
    if (
      !partial ||
      headers.has("if-match") ||
      headers.has("if-unmodified-since") ||
      !ifRangeMatches(headers.get("if-range"), source)
    ) {
      if (!execution) {
        await cancel(source);
        return failure();
      }
      const transfer = fixedBody(source, film.bytes, request.signal);
      try {
        const response = new Response(transfer.body, { headers: stored });
        execution.waitUntil(transfer.done.catch(() => {}));
        return response;
      } catch (error) {
        transfer.abort();
        await transfer.done.catch(() => {});
        throw error;
      }
    }

    const cache = await storage.open("composer-public-films-v1");
    const key = new Request(origin + film.href + "?film-sha256=" + film.sha256);
    const matchHeaders = new Headers();
    for (const name of ["range", "if-none-match", "if-modified-since"]) {
      const value = headers.get(name);
      if (value !== null) matchHeaders.set(name, value);
    }
    const lookup = new Request(key, { headers: matchHeaders });
    let response = await cache.match(lookup);
    if (response) await cancel(source);
    else {
      const transfer = fixedBody(source, film.bytes, request.signal);
      // Both producer and cache consumer must finish. A rejected cache write
      // aborts the producer; no detached pipe, partial cache result or retry.
      let put: Promise<unknown> | undefined;
      try {
        put = cache.put(key, new Response(transfer.body, { headers: stored }));
        await Promise.all([transfer.done, put]);
      } catch (error) {
        transfer.abort();
        await Promise.allSettled([transfer.done, put]);
        throw error;
      }
      response = await cache.match(lookup);
    }
    if (!response) return failure();
    const contentRange = response.headers.get("content-range");
    const valid =
      (response.status === 304 &&
        response.headers.get("etag") === source.headers.get("etag")) ||
      (response.status === 416 && contentRange === "bytes */" + film.bytes) ||
      (response.status === 206 &&
        validPartial(response, film.bytes, contentType) &&
        response.headers.get("etag") === source.headers.get("etag") &&
        response.headers.get("content-type") === contentType);
    if (
      !valid ||
      response.headers.has("set-cookie") ||
      response.headers.has("content-encoding")
    ) {
      await cancel(response);
      return failure();
    }
    return response;
  } catch {
    if (source) await cancel(source);
    return failure();
  }
}
