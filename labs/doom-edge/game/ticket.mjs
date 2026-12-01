const encoder = new TextEncoder();
const cookieName = "doom_lab";
const lifetimeMs = 300_000;

function macKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function authorize(request, secret) {
  if (!secret || request.headers.get("Authorization") !== `Bearer ${secret}`) {
    return new Response("Not found", { status: 404 });
  }
  const token = `${Date.now() + lifetimeMs}.${crypto.randomUUID()}`;
  const signature = await crypto.subtle.sign("HMAC", await macKey(secret), encoder.encode(token));
  const encoded = Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return new Response(null, { status: 204, headers: {
    "Cache-Control": "no-store",
    "Set-Cookie": `${cookieName}=${token}.${encoded}; Path=/; Max-Age=300; HttpOnly; SameSite=Strict${secure}`,
  } });
}

export async function authorizedSocket(request, secret) {
  if (!secret) return false;
  const cookie = request.headers.get("Cookie")?.split(";").map(value => value.trim())
    .find(value => value.startsWith(cookieName + "="));
  const match = /^doom_lab=(\d{13})\.([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(cookie ?? "");
  if (!match || Number(match[1]) <= Date.now()) return false;
  const signature = Uint8Array.from(match[3].match(/../g), byte => parseInt(byte, 16));
  return crypto.subtle.verify("HMAC", await macKey(secret), signature, encoder.encode(`${match[1]}.${match[2]}`));
}
