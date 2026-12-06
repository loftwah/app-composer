import { createServer } from "node:http";
import { once } from "node:events";
import { NodeOAuthClient, buildAtprotoLoopbackClientMetadata, requestLocalLock } from "@atproto/oauth-client-node";
import { collection } from "./recipe-record.mjs";

export function recipeScope(role) {
  if (role === "publisher") return `atproto repo:${collection}?action=create&action=update&action=delete`;
  if (role === "remixer") return `atproto repo:${collection}?action=create`;
  throw new Error("Choose publisher or remixer.");
}

export class RecipeGrantError extends Error {}

export function assertRecipeGrant(token, did, role) {
  const expected = new URLSearchParams(recipeScope(role).split("?")[1]).getAll("action").sort();
  const scopes = token.scope.split(/\s+/).filter(Boolean);
  const permission = scopes.find(scope => scope.startsWith("repo:") || scope.startsWith("repo?"));
  const [resource, query] = (permission ?? "").split("?");
  const filters = new URLSearchParams(query);
  const collections = filters.getAll("collection");
  const collectionMatches = (resource === `repo:${collection}` && !collections.length) ||
    (resource === "repo" && collections.length === 1 && collections[0] === collection);
  const actions = filters.getAll("action").sort();
  const actionsMatch = actions.join() === expected.join() || (role === "publisher" && actions.length === 0);
  if (token.sub !== did || scopes.length !== 2 || !scopes.includes("atproto") || !collectionMatches ||
      [...filters.keys()].some(key => key !== "action" && key !== "collection") || !actionsMatch) {
    throw new RecipeGrantError("The approved identity or recipe permissions did not match.");
  }
}

export function waitForRecipeCallback(server, redirect, states, signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    signal.addEventListener("abort", () => reject(
      signal.reason instanceof RecipeGrantError ? signal.reason : new RecipeGrantError("Browser authorization expired."),
    ), { once: true });
    let received = false;
    server.on("request", (request, response) => {
      const url = URL.canParse(request.url, redirect) ? new URL(request.url, redirect) : undefined;
      const state = url?.searchParams.get("state");
      const headers = { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8", "Referrer-Policy": "no-referrer" };
      if (received || request.method !== "GET" || request.headers.host !== redirect.host || url?.origin !== redirect.origin ||
          url.pathname !== redirect.pathname || !state || !states.has(state)) {
        response.writeHead(400, headers);
        response.end("This callback does not match the current authorization request.");
        return;
      }
      received = true;
      response.writeHead(200, headers);
      response.end("Authorization response received. Check the terminal for the result.");
      resolve(url.searchParams);
    });
  });
}

const store = map => ({
  async get(key) { return map.get(key); },
  async set(key, value) { map.set(key, value); },
  async del(key) { map.delete(key); },
});

export async function withRecipeSession(did, role, operate, inspect) {
  const states = new Map();
  const sessions = new Map();
  const cancelled = new AbortController();
  const signal = AbortSignal.any([AbortSignal.timeout(240_000), cancelled.signal]);
  const interrupt = () => cancelled.abort(new RecipeGrantError("Browser authorization cancelled."));
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const redirect = new URL(`http://127.0.0.1:${server.address().port}/callback`);
  process.once("SIGINT", interrupt);
  process.once("SIGTERM", interrupt);
  let session;
  try {
    const scope = recipeScope(role);
    const client = new NodeOAuthClient({
      clientMetadata: buildAtprotoLoopbackClientMetadata({ scope, redirect_uris: [redirect.href] }),
      stateStore: store(states),
      sessionStore: store(sessions),
      requestLock: requestLocalLock,
    });
    const consent = await client.authorize(did, { scope, signal });
    if (!operate) {
      const publicRead = await inspect?.(client.identityResolver);
      return { accepted: true, issuer: consent.origin, scope, publicRead };
    }
    const callback = waitForRecipeCallback(server, redirect, states, signal);
    console.error(`Open this link in the browser for ${did}.\n${consent.href}`);
    ({ session } = await client.callback(await callback));
    const token = await session.getTokenInfo(false);
    assertRecipeGrant(token, did, role);
    signal.throwIfAborted();
    return await operate(session, client.identityResolver, signal);
  } finally {
    try {
      await session?.signOut();
    } catch {
      throw new RecipeGrantError("Session revocation could not be confirmed. Check the account’s connected apps.");
    } finally {
      process.off("SIGINT", interrupt);
      process.off("SIGTERM", interrupt);
      sessions.clear();
      states.clear();
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
  }
}
