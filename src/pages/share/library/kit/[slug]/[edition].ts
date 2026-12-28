import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import paths, { coverage } from "virtual:share-web-files";
import { nativeShareArtwork } from "../../../../../lib/share-catalogue-asset.ts";
import { publishedMedia } from "../../../../../lib/share-library.ts";
import {
  releaseKits,
  packageRelease,
} from "../../../../../lib/share-release-kit.ts";

const digests = new Map(paths.map((p, i) => [p, coverage.digests[i]!]));
const extras = new Map(coverage.extras);
export const GET: APIRoute = async ({ params, request }) => {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
    "X-Content-Type-Options": "nosniff",
  };
  const fail = (status: number) => new Response(null, { status, headers });
  const { slug = "", edition = "" } = params;
  if (
    !/^[a-z-]{1,60}$/.test(slug) ||
    !/^([a-f0-9]{64})\.(zip|json)$/.test(edition)
  )
    return fail(404);
  const runtime = env as unknown as {
    USAGE_LIMIT?: {
      limit(input: { key: string }): Promise<{ success: boolean }>;
    };
    ASSETS?: { fetch(request: Request): Promise<Response> };
  };
  if (
    runtime.USAGE_LIMIT &&
    !(
      await runtime.USAGE_LIMIT.limit({
        key:
          "share-kit:" + (request.headers.get("CF-Connecting-IP") ?? "local"),
      })
    ).success
  )
    return fail(429);
  // All members are native. Never fetch a user-supplied archive, legacy
  // catalogue, manifest, external film or arbitrary URL during assembly.
  const art = nativeShareArtwork();
  const kit = (
    await releaseKits(publishedMedia(art, []), art, digests, extras)
  ).get(slug);
  if (!kit || edition.split(".")[0] !== kit.revision) return fail(404);
  if (edition.endsWith(".json")) return Response.json(kit, { headers });
  try {
    const bytes = await packageRelease(kit, async (path) => {
      const response = await runtime.ASSETS?.fetch(
        new Request(new URL(path, request.url)),
      );
      if (response?.status !== 200) throw Error("Unavailable");
      return new Uint8Array(await response.arrayBuffer());
    });
    return new Response(bytes, {
      headers: {
        ...headers,
        "Content-Type": "application/zip",
        "Content-Disposition":
          'attachment; filename="' +
          slug +
          "-" +
          kit.revision.slice(0, 12) +
          '.zip"',
      },
    });
  } catch {
    return fail(503);
  }
};
