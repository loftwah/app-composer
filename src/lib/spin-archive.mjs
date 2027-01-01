// The 27-file legacy package has a fixed membership. Changing even a caption
// requires a new review. A withdrawal must never block deploying the site.
export const archivePath = "/campaign/spin/arcade/spin-arcade.zip";
export const archiveHash =
  "e8187c42b44200c50ba9dfd01219620a59be8db270bd0cf5c2c19429cf4a7cf1";
/** @param {BufferSource} bytes */
const digest = async (bytes) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (n) => n.toString(16).padStart(2, "0"),
  ).join("");
/** @param {{id:string}[]} records */
export async function archiveCurrent(records) {
  const contributors = records.filter((a) =>
    a.id.startsWith("composer-spin-arcade-"),
  );
  return (
    (await digest(new TextEncoder().encode(JSON.stringify(contributors)))) ===
    "8d4042b59379eb0d5241626ed3d3de83a57d7b79eb12ca815056ef27c3391f4f"
  );
}
/** @param {Request} request @param {{fetch:(request:Request)=>Promise<Response>}|undefined} assets @param {{id:string}[]} records */
export async function archiveResponse(request, assets, records) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  };
  const unavailable = () => new Response(null, { status: 404, headers });
  if (
    !assets ||
    !["GET", "HEAD"].includes(request.method) ||
    !(await archiveCurrent(records))
  )
    return unavailable();
  const file = await assets.fetch(
    new Request(new URL(archivePath, request.url)),
  );
  if (file.status !== 200) return unavailable();
  const bytes = await file.arrayBuffer();
  if ((await digest(bytes)) !== archiveHash) return unavailable();
  return new Response(request.method === "HEAD" ? null : bytes, {
    headers: {
      ...headers,
      "Content-Type": "application/zip",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": 'attachment; filename="spin-arcade.zip"',
    },
  });
}
