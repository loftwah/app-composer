import type {
  HTMLRewriter as WorkerHTMLRewriter,
  Response as WorkerResponse,
} from "@cloudflare/workers-types";
import { observation, postcardJourney, type PostcardObservation } from "./postcard-observation.ts";
export { postcardJourney, readPostcardObservation, type PostcardObservation } from "./postcard-observation.ts";

async function inspectForm(body: ReadableStream<Uint8Array>) {
  const Rewriter = (
    globalThis as unknown as { HTMLRewriter: typeof WorkerHTMLRewriter }
  ).HTMLRewriter;
  const form =
    'form#guest-postcard[method="post"][action="/api/guest-postcard"]';
  const fields = new Set<string>();
  const required = [
    'input[name="code"][required]',
    'textarea[name="caption"][required]',
    'input[type="checkbox"][name="consent"][required]',
    "button",
  ];
  const rewriter = new Rewriter();
  for (const field of required) {
    rewriter.on(form + " " + field, {
      element() {
        fields.add(field);
      },
    });
  }
  const content = new Uint8Array(128 * 1024);
  let bytes = 0;
  const limited = body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.length;
        if (bytes > 128 * 1024)
          throw Error("Postcard response exceeds the check limit.");
        content.set(chunk, bytes - chunk.length);
        controller.enqueue(chunk);
      },
    }),
  );
  const scanned = rewriter.transform(
    new Response(limited) as unknown as WorkerResponse,
  ) as unknown as Response;
  await scanned.body!.pipeTo(new WritableStream());
  const hash = await crypto.subtle.digest("SHA-256", content.subarray(0, bytes));
  return {
    present: fields.size === required.length,
    digest: Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join(""),
  };
}

export async function checkPostcardJourney(
  request: typeof fetch = fetch,
): Promise<PostcardObservation> {
  let contentSha256: string | undefined;
  let reason: PostcardObservation["reason"] = "response-unverified";
  try {
    const response = await request(postcardJourney.url, {
      method: "GET",
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (App Composer verification)" },
      signal: AbortSignal.timeout(5000),
    });
    if (response.headers.get("cf-mitigated") === "challenge") {
      await response.body?.cancel();
    } else if (
      response.status === 404 ||
      response.status === 410 ||
      response.status >= 500
    ) {
      reason = "route-failed";
      await response.body?.cancel();
    } else if (
      response.status === 200 &&
      response.body &&
      response.headers
        .get("Content-Type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() === "text/html"
    ) {
      const page = await inspectForm(response.body);
      contentSha256 = page.digest;
      reason = page.present
        ? "form-present"
        : "form-missing";
    } else {
      await response.body?.cancel();
    }
  } catch {
    // A blocked or incomplete probe is an unavailable observation.
  }
  return observation(reason, new Date().toISOString(), contentSha256);
}
